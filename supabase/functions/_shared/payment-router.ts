// Invoice creation falls back; verification never switches the issuing gateway.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { makeDynamicQris, isValidStaticQris } from './qris-dynamic.ts';
import { wijayaConfigured, wijayaCreate, wijayaTest, wijayaVerify } from './wijayapay.ts';
import { orderProviders, PROVIDERS, type Provider } from './payment-match.ts';
export { PROVIDERS, orderProviders };
export type { Provider };

type Db = ReturnType<typeof createClient>;
let client: Db | null = null;
export function db(): Db {
  if (client) return client;
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) throw new Error('payment_backend_unavailable');
  client = createClient(url, key);
  return client;
}
export async function getChoice() {
  const { data, error } = await db().from('site_settings').select('key,value').in('key', ['payment_primary', 'payment_backup']);
  if (error) throw new Error('payment_choice_unavailable');
  const settings = new Map((data || []).map((r: any) => [r.key, String(r.value || '')]));
  const primary = settings.get('payment_primary') || 'pakasir';
  const backup = settings.get('payment_backup') || 'none';
  return { primary: PROVIDERS.includes(primary as Provider) ? primary : 'pakasir',
    backup: PROVIDERS.includes(backup as Provider) && backup !== primary ? backup : 'none' };
}
export async function getState() {
  const { data, error } = await db().from('payment_gateway_state').select('status,last_ok_at,last_error').eq('provider', 'wijayapay').maybeSingle();
  if (error) throw new Error('payment_state_unavailable');
  return data || { status: 'unconfigured', last_ok_at: null, last_error: null };
}
export async function setState(patch: Record<string, unknown>) {
  const { error } = await db().from('payment_gateway_state').upsert({ provider: 'wijayapay', ...patch, updated_at: new Date().toISOString() });
  if (error) throw new Error('payment_state_save_failed');
}
export async function providerReady(p: Provider): Promise<string | null> {
  if (p === 'pakasir') return Deno.env.get('PAKASIR_API_KEY') && Deno.env.get('PAKASIR_PROJECT_SLUG') ? null : 'Pakasir belum diatur.';
  if (!wijayaConfigured()) return 'Kode Merchant dan API Key WijayaPay belum diisi.';
  try {
    await wijayaTest();
    await setState({ status: 'connected', last_ok_at: new Date().toISOString(), last_error: null });
    return null;
  } catch (e) {
    const message = (e as Error).message;
    await setState({ status: 'error', last_error: message });
    return message;
  }
}
function compat(qr: string, amount: number, expired: string, provider: string, fallback = false) {
  const payment = { payment_number: qr, total_payment: amount, expired_at: expired, txn_id: '' };
  return { ok: !!qr, status: 200, json: async () => ({ provider, fallback_used: fallback, payment, transaction: payment }) };
}
async function record(ref: string, provider: string, amount: number, fallback: boolean, patch: Record<string, unknown> = {}) {
  const { error } = await db().from('payment_unique_amounts').upsert({ order_ref: ref, provider, base_amount: amount,
    unique_amount: amount, fallback_used: fallback, ...patch });
  if (error) throw new Error('payment_reference_save_failed');
}
function unavailable(message: string) {
  return { ok: false, status: 503, json: async () => ({ error: 'payment_unavailable', message }) };
}
export async function routerCreateQris(orderId: string, amount: number, pakasirCreate: () => Promise<any>, showQr = '') {
  if (!Number.isSafeInteger(amount) || amount < 100 || !orderId) return unavailable('Nominal atau referensi tidak valid.');
  const { data: existing, error } = await db().from('payment_unique_amounts').select('*').eq('order_ref', orderId).maybeSingle();
  if (error) return unavailable('Catatan pembayaran tidak dapat dibaca.');
  if (existing) {
    if (existing.base_amount !== amount) return unavailable('Nominal pesanan lama berbeda. Buat pesanan baru.');
    if (existing.qr_string) return compat(existing.qr_string, existing.unique_amount, existing.expires_at, existing.provider, existing.fallback_used);
    if (existing.provider === 'pakasir') return await pakasirCreate();
    return unavailable('Pesanan lama hanya dapat diproses melalui bukti transaksi.');
  }
  // Per-show merchant QR remains available as exact-price manual proof payment.
  if (showQr && isValidStaticQris(showQr)) {
    const qr = makeDynamicQris(showQr, amount);
    const expired = new Date(Date.now() + 15 * 60_000).toISOString();
    await record(orderId, 'manual', amount, false, { qr_string: qr, expires_at: expired });
    return compat(qr, amount, expired, 'manual');
  }
  const { primary, backup } = await getChoice();
  const providers = orderProviders(primary, backup);
  const errors: string[] = [];
  for (const [i, provider] of providers.entries()) {
    try {
      // Record before calling the provider so early callbacks cannot be verified elsewhere.
      await record(orderId, provider, amount, i > 0, { qr_string: null, matched_ref: null, paid_at: null });
      if (provider === 'pakasir') {
        const response = await pakasirCreate();
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const body = await response.json();
        const payment = body.payment;
        await record(orderId, provider, amount, i > 0, { qr_string: payment.payment_number,
          unique_amount: Number(payment.total_payment || amount), ...(payment.expired_at ? { expires_at: payment.expired_at } : {}) });
        return { ...response, json: async () => ({ ...body, provider, fallback_used: i > 0 }) };
      }
      const tx = await wijayaCreate(orderId, amount);
      await record(orderId, provider, amount, i > 0, { qr_string: tx.qr, matched_ref: tx.ref, expires_at: tx.expired });
      await setState({ status: 'connected', last_ok_at: new Date().toISOString(), last_error: null });
      return compat(tx.qr, amount, tx.expired, provider, i > 0);
    } catch (e) {
      const detail = (e as Error).message;
      errors.push(`${provider}: ${detail}`);
      if (provider === 'wijayapay') await setState({ status: 'error', last_error: detail }).catch(() => {});
    }
  }
  try {
    const { notifyTelegramAdmins } = await import('./telegram-admin.ts');
    await notifyTelegramAdmins(db(), `⚠️ Pembayaran gangguan\n${errors.join('\n')}`);
  } catch { /* notification is best effort */ }
  return unavailable('Pembayaran sedang gangguan. Kirim bukti transaksi atau hubungi admin.');
}
export async function routerVerifyPaid(orderId: string, amount: number, pakasirVerify: () => Promise<any>) {
  const { data: row, error } = await db().from('payment_unique_amounts').select('*').eq('order_ref', orderId).maybeSingle();
  if (error) return { paid: false, status: 'unreachable' };
  if (!row || row.provider === 'pakasir') return await pakasirVerify();
  if (row.provider !== 'wijayapay') return { paid: false, status: 'pending' };
  if (row.base_amount !== amount || row.unique_amount !== amount) return { paid: false, status: 'mismatch' };
  try {
    const verified = await wijayaVerify(orderId, amount, String(row.matched_ref || ''));
    if (verified.paid) {
      const { error: saved } = await db().from('payment_unique_amounts').update({ paid_at: new Date().toISOString() }).eq('order_ref', orderId).eq('provider', 'wijayapay');
      if (saved) return { paid: false, status: 'unreachable' };
    }
    return verified;
  } catch (e) { return { paid: false, status: 'unreachable', detail: (e as Error).message }; }
}
