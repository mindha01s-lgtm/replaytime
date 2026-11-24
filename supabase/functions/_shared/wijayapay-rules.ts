import { createHash, timingSafeEqual } from 'node:crypto';

// WijayaPay's documented signature is MD5(code_merchant + api_key + ref_id).
// Keep this server-only; callbacks also require a fresh status API check.
export function wijayaSignature(merchant: string, key: string, ref: string): string {
  return createHash('md5').update(merchant + key + ref).digest('hex');
}

export function validWijayaSignature(received: string, expected: string): boolean {
  if (!/^[a-f0-9]{32}$/i.test(received) || !/^[a-f0-9]{32}$/i.test(expected)) return false;
  return timingSafeEqual(Buffer.from(received.toLowerCase()), Buffer.from(expected.toLowerCase()));
}

export function wijayaExpiry(raw: unknown): string {
  const value = String(raw || '');
  const iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)
    ? value.replace(' ', 'T') + '+07:00' : value;
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) throw new Error('wijayapay_invalid_expiry');
  return date.toISOString();
}

export function verifyWijayaResult(body: any, ref: string, amount: number, transactionRef: string) {
  const tx = body?.data;
  const status = String(body?.status_pembayaran ?? body?.status ?? '').toLowerCase();
  if (body?.success === false || !tx || typeof tx !== 'object') return { paid: false, status: 'not_found' };
  if (String(tx.ref_id || '') !== ref || !transactionRef || String(tx.trx_reference || '') !== transactionRef) {
    return { paid: false, status: 'mismatch', detail: 'reference_mismatch' };
  }
  if (!Number.isSafeInteger(amount) || amount < 100 || Number(tx.total_bayar ?? tx.total_dibayar) !== amount) {
    return { paid: false, status: 'mismatch', detail: 'amount_mismatch' };
  }
  if (tx.is_sandbox === true || body.is_sandbox === true) return { paid: false, status: 'sandbox' };
  return { paid: status === 'paid', status: status || 'pending' };
}