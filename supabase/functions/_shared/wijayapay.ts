import { wijayaSignature, wijayaExpiry, verifyWijayaResult } from './wijayapay-rules.ts';
import { isValidStaticQris, parseTlv } from './qris-dynamic.ts';

// Type-only declaration lets the server adapter be exercised by the app's Node test runner.
declare const Deno: { env: { get(name: string): string | undefined } };

const BASE = 'https://gateway.wijayapay.com';
export function wijayaConfigured(): boolean {
  return !!(Deno.env.get('WIJAYAPAY_MERCHANT_CODE') && Deno.env.get('WIJAYAPAY_API_KEY'));
}
function credentials() {
  const merchant = Deno.env.get('WIJAYAPAY_MERCHANT_CODE');
  const key = Deno.env.get('WIJAYAPAY_API_KEY');
  if (!merchant || !key) throw new Error('wijayapay_not_configured');
  return { merchant, key };
}

async function request(path: string, ref?: string, amount?: number) {
  const { merchant, key } = credentials();
  const url = new URL(path, BASE);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  let body: string | undefined;
  if (amount !== undefined && ref) {
    if (!Number.isSafeInteger(amount) || amount < 100) throw new Error('wijayapay_invalid_amount');
    const backend = Deno.env.get('SUPABASE_URL');
    if (!backend) throw new Error('payment_backend_unavailable');
    headers['X-Signature'] = wijayaSignature(merchant, key, ref);
    body = JSON.stringify({ code_merchant: merchant, api_key: key, code_payment: 'QRIS', ref_id: ref,
      customer_name: 'Pembeli ReplayTime', nominal: amount, callback_url: `${backend}/functions/v1/wijayapay-webhook` });
  } else {
    url.searchParams.set('code_merchant', merchant);
    url.searchParams.set('api_key', key);
    if (ref) url.searchParams.set('ref_id', ref);
  }
  let response: Response;
  try { response = await fetch(url, { method: body ? 'POST' : 'GET', headers, body, signal: AbortSignal.timeout(8000) }); }
  catch { throw new Error('WijayaPay tidak dapat dihubungi. Periksa koneksi atau izin IP merchant.'); }
  const data: any = await response.json().catch(() => null);
  if (!response.ok || !data || data.success === false) {
    // Provider bodies may echo API keys. Never log/return raw bodies or credential-bearing URLs.
    const raw = String(data?.message || data?.error || 'Layanan menolak permintaan.');
    const safe = raw.split(key).join('[dirahasiakan]').split(merchant).join('[dirahasiakan]').replace(/https?:\/\/\S+/g, '[alamat layanan]').slice(0, 200);
    throw new Error(`WijayaPay (HTTP ${response.status}): ${safe}`);
  }
  return data;
}

export async function wijayaTest() {
  const data = await request('/api/get-payment');
  // The public docs show an array of channel objects; require QRIS capability.
  const channels = Array.isArray(data) ? data : Array.isArray(data.data) ? data.data : [];
  if (!channels.some((c: any) => String(c.code_payment ?? c.payment_method ?? c.code ?? '').toUpperCase() === 'QRIS')) {
    throw new Error('WijayaPay terhubung, tetapi channel QRIS belum tersedia untuk merchant ini.');
  }
}

export async function wijayaCreate(ref: string, amount: number) {
  const body = await request('/api/transaction/create', ref, amount);
  const tx = body?.data;
  if (!tx || String(tx.ref_id || '') !== ref || !String(tx.trx_reference || '')) throw new Error('wijayapay_invalid_reference');
  if (Number(tx.total_bayar) !== amount) throw new Error('WijayaPay mengembalikan nominal berbeda dari harga. QRIS tidak diterbitkan.');
  const qr = String(tx.qr_string || '');
  if (!isValidStaticQris(qr) || Number(parseTlv(qr).find((t) => t.tag === '54')?.value) !== amount) throw new Error('wijayapay_invalid_qris_amount');
  return { qr, amount, ref: String(tx.trx_reference), expired: wijayaExpiry(tx.expired) };
}

export async function wijayaVerify(ref: string, amount: number, transactionRef: string) {
  return verifyWijayaResult(await request('/api/get-status', ref), ref, amount, transactionRef);
}