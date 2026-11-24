// Pemilih jalur pembayaran: Utama -> Cadangan. Jalur: pakasir | gobiz (GoPay Merchant) | paynotif.
// Pesanan selalu diperiksa di jalur tempat QRIS-nya dibuat (dicatat di payment_unique_amounts).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { makeDynamicQris, isValidStaticQris } from './qris-dynamic.ts';
import { paynotifRequest } from './paynotif-client.ts';

import { orderProviders, matchGobiz, matchPaynotif, PROVIDERS, type Provider } from './payment-match.ts';
export { PROVIDERS, orderProviders };
export type { Provider };
const GOMERCH = 'https://pg-gomerch-rs.vercel.app';
const TIMEOUT = 8000;

type Db = ReturnType<typeof createClient>;
let _db: Db | null = null;
export function db(): Db {
  if (!_db) _db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  return _db;
}


export async function getChoice(): Promise<{ primary: string; backup: string }> {
  const { data } = await db().from('site_settings').select('key,value').in('key', ['payment_primary', 'payment_backup']);
  const m = new Map((data || []).map((r: any) => [r.key, String(r.value || '')]));
  return { primary: m.get('payment_primary') || 'pakasir', backup: m.get('payment_backup') || 'none' };
}

export async function getState(provider: 'gobiz' | 'paynotif') {
  const { data } = await db().from('payment_gateway_state').select('*').eq('provider', provider).maybeSingle();
  return (data as any) || { provider, config: {}, status: 'unconfigured' };
}

export async function setState(provider: 'gobiz' | 'paynotif', patch: Record<string, unknown>) {
  const cur = await getState(provider);
  const row = { provider, config: cur.config || {}, status: cur.status, ...patch, updated_at: new Date().toISOString() };
  await db().from('payment_gateway_state').upsert(row);
}

async function post(url: string, body: unknown) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(TIMEOUT) });
  return (await r.json().catch(() => ({}))) as any;
}

// ---------- GoBiz / GoPay Merchant ----------
export async function gobizRequestOtp(phone: string) { return await post(`${GOMERCH}/api/auth/otp`, { phone }); }
export async function gobizVerifyOtp(otp: string, otp_token: string, session_id: string) {
  return await post(`${GOMERCH}/api/auth/verify`, { otp, otp_token, session_id });
}

async function gobizRefresh(cfg: any): Promise<any | null> {
  if (!cfg.refresh_token) return null;
  const d = await post(`${GOMERCH}/api/auth/refresh`, { refresh_token: cfg.refresh_token }).catch(() => null);
  if (!d?.success || !d.data?.access_token) return null;
  const next = { ...cfg, access_token: d.data.access_token, refresh_token: d.data.refresh_token || cfg.refresh_token };
  await setState('gobiz', { config: next });
  return next;
}

let mutasiCache: { at: number; tx: any[] } | null = null;
export async function gobizMutasi(force = false): Promise<any[]> {
  if (!force && mutasiCache && Date.now() - mutasiCache.at < 5000) return mutasiCache.tx;
  const st = await getState('gobiz');
  let cfg = st.config || {};
  if (!cfg.access_token || !cfg.merchant_id) throw new Error('gobiz_not_connected');
  let d = await post(`${GOMERCH}/api/mutasi`, { access_token: cfg.access_token, merchant_id: cfg.merchant_id });
  if (!d?.success) {
    const n = await gobizRefresh(cfg);
    if (!n) { await setState('gobiz', { status: 'session_expired', last_error: String(d?.message || 'mutasi gagal').slice(0, 200) }); throw new Error('gobiz_session_expired'); }
    cfg = n;
    d = await post(`${GOMERCH}/api/mutasi`, { access_token: cfg.access_token, merchant_id: cfg.merchant_id });
    if (!d?.success) { await setState('gobiz', { status: 'session_expired', last_error: String(d?.message || 'mutasi gagal').slice(0, 200) }); throw new Error('gobiz_session_expired'); }
  }
  const tx = Array.isArray(d.data?.transactions) ? d.data.transactions : [];
  mutasiCache = { at: Date.now(), tx };
  await setState('gobiz', { status: 'connected', last_ok_at: new Date().toISOString(), last_error: null });
  return tx;
}

// ---------- PayNotif ----------
export async function paynotifPending(): Promise<any[]> {
  const r = await paynotifRequest((name) => Deno.env.get(name));
  const d = (await r.json().catch(() => ({}))) as any;
  if (!r.ok || !d?.success || !Array.isArray(d.data)) {
    await setState('paynotif', { status: 'error', last_error: `PayNotif tidak dapat diperiksa (HTTP ${r.status}).` });
    throw new Error('paynotif_unreachable');
  }
  await setState('paynotif', { status: 'connected', last_ok_at: new Date().toISOString(), last_error: null });
  return Array.isArray(d.data) ? d.data : [];
}
async function paynotifDelete(amount: number) {
  await paynotifRequest((name) => Deno.env.get(name), amount).catch(() => {});
}

// ---------- Kesiapan ----------
export async function providerReady(p: Provider): Promise<string | null> {
  if (p === 'pakasir') return Deno.env.get('PAKASIR_API_KEY') && Deno.env.get('PAKASIR_PROJECT_SLUG') ? null : 'pakasir_not_configured';
  const st = await getState(p);
  if (!st.config?.static_qr) return 'static_qr_missing';
  if (p === 'gobiz') {
    if (!st.config?.access_token) return 'gobiz_not_connected';
    try { await gobizMutasi(); } catch (e) { return String((e as Error).message); }
    return null;
  }
  try { await paynotifPending(); } catch (e) { return String((e as Error).message); }
  return null;
}

function compat(qr: string, total: number, expired: string, extra: Record<string, unknown> = {}) {
  const payment = { payment_number: qr, total_payment: total, expired_at: expired, txn_id: '' };
  return { ok: !!qr, status: qr ? 200 : 502, json: async () => ({ ...extra, payment, transaction: payment }) };
}

async function notifyAllFailed(errors: string[]) {
  try {
    const { notifyTelegramAdmins } = await import('./telegram-admin.ts');
    await notifyTelegramAdmins(db() as any, `⚠️ *Pembayaran gangguan*\nSemua jalur gagal membuat QRIS:\n${errors.join('\n')}`);
  } catch { /* ignore */ }
}

export async function routerCreateQris(orderId: string, amount: number, pakasirCreate: () => Promise<any>, showQr = '') {
  const { primary, backup } = await getChoice();
  const list = orderProviders(primary, backup);
  const errors: string[] = [];
  // QRIS statis milik show: dijadikan dinamis sesuai harga. Pembayaran dipantau PayNotif/GoBiz bila siap,
  // selain itu dicatat 'manual' dan dikonfirmasi lewat bukti transaksi + persetujuan admin.
  if (showQr && isValidStaticQris(showQr)) {
    let prov = 'manual';
    for (const p of list) { if (p !== 'pakasir' && !(await providerReady(p).catch(() => 'err'))) { prov = p; break; } }
    const { data: uniq, error } = await db().rpc('service_reserve_unique_amount', { _ref: orderId, _provider: prov, _base: Math.floor(amount), _fallback: false });
    if (!error && uniq) {
      const expired = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      return compat(makeDynamicQris(showQr, Number(uniq)), Number(uniq), expired, { provider: prov, show_qris: true });
    }
    errors.push(`show_qris: reserve_failed`);
  }
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    try {
      if (p === 'pakasir') {
        const r = await pakasirCreate();
        if (r.ok) {
          if (i > 0) await db().from('payment_unique_amounts').upsert({ order_ref: orderId, provider: 'pakasir', base_amount: amount, unique_amount: amount, fallback_used: true });
          return r;
        }
        errors.push(`pakasir: http_${r.status}`);
        continue;
      }
      const why = await providerReady(p);
      if (why) { errors.push(`${p}: ${why}`); continue; }
      const st = await getState(p);
      const { data: uniq, error } = await db().rpc('service_reserve_unique_amount', { _ref: orderId, _provider: p, _base: Math.floor(amount), _fallback: i > 0 });
      if (error || !uniq) { errors.push(`${p}: reserve_failed`); continue; }
      const qr = makeDynamicQris(st.config.static_qr, Number(uniq));
      const expired = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      return compat(qr, Number(uniq), expired, { provider: p, fallback_used: i > 0 });
    } catch (e) {
      errors.push(`${p}: ${String((e as Error).message || e).slice(0, 120)}`);
    }
  }
  await notifyAllFailed(errors);
  return { ok: false, status: 503, json: async () => ({ error: 'payment_unavailable', message: 'Pembayaran sedang gangguan, coba lagi atau hubungi admin.', providers: errors }) };
}



export async function routerVerifyPaid(orderId: string, _amount: number, pakasirVerify: () => Promise<any>) {
  const { data: row } = await db().from('payment_unique_amounts').select('*').eq('order_ref', orderId).maybeSingle();
  if (!row || (row as any).provider === 'pakasir') return await pakasirVerify();
  const r = row as any;
  if (r.paid_at) return { paid: true, status: 'paid' };
  if (r.provider === 'manual') return { paid: false, status: 'pending' };
  if (new Date(r.expires_at).getTime() + 10 * 60_000 < Date.now()) return { paid: false, status: 'expired' };
  try {
    if (r.provider === 'gobiz') {
      const tx = await gobizMutasi();
      const { data: usedRows } = await db().from('payment_unique_amounts').select('matched_ref').eq('provider', 'gobiz').not('matched_ref', 'is', null).gte('created_at', new Date(Date.now() - 86400000).toISOString());
      const used = new Set((usedRows || []).map((u: any) => String(u.matched_ref)));
      const m = matchGobiz(tx, r.unique_amount, r.created_at, used);
      if (!m) return { paid: false, status: 'pending' };
      const ref = String(m.transactionId || m.order_id || m.id || `${r.unique_amount}-${m.time}`);
      const { error } = await db().from('payment_unique_amounts').update({ paid_at: new Date().toISOString(), matched_ref: ref }).eq('order_ref', orderId).is('paid_at', null);
      if (error) return { paid: false, status: 'mismatch', detail: 'tx_already_used' };
      return { paid: true, status: 'paid' };
    }
    const list = await paynotifPending();
    const m = matchPaynotif(list, r.unique_amount, r.created_at);
    if (!m) return { paid: false, status: 'pending' };
    const ref = `pn-${r.unique_amount}-${m.created_at}`;
    const { error } = await db().from('payment_unique_amounts').update({ paid_at: new Date().toISOString(), matched_ref: ref }).eq('order_ref', orderId).is('paid_at', null);
    if (error) return { paid: false, status: 'mismatch', detail: 'notif_already_used' };
    await paynotifDelete(r.unique_amount);
    return { paid: true, status: 'paid' };
  } catch (e) {
    return { paid: false, status: 'unreachable', detail: String((e as Error).message).slice(0, 120) };
  }
}
