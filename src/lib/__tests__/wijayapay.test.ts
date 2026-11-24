import { describe, it, expect, vi, afterEach } from 'vitest';
import { wijayaCreate } from '../../../supabase/functions/_shared/wijayapay';
import { validWijayaSignature, verifyWijayaResult, wijayaExpiry, wijayaSignature } from '../../../supabase/functions/_shared/wijayapay-rules';
import { makeDynamicQris, crc16ccitt, parseTlv } from '../../../supabase/functions/_shared/qris-dynamic';

const paid = { status_pembayaran: 'paid', data: { ref_id: 'show-1', trx_reference: 'WPTRX1', total_bayar: 8000 } };
describe('WijayaPay strict invoices', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('creates QRIS using the documented code_payment field and exactly 8000', async () => {
    const env: Record<string, string> = { WIJAYAPAY_MERCHANT_CODE: 'test-merchant', WIJAYAPAY_API_KEY: 'test-key', SUPABASE_URL: 'https://test.invalid' };
    vi.stubGlobal('Deno', { env: { get: (name: string) => env[name] } });
    vi.stubGlobal('AbortSignal', { timeout: () => new AbortController().signal });
    const raw = '0002010102115204481453033605802ID5904TEST6007JAKARTA6304';
    const qr = makeDynamicQris(raw + crc16ccitt(raw), 8000);
    const send = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true, data: {
      ref_id: 'show-1', trx_reference: 'WPTRX1', total_bayar: 8000, qr_string: qr, expired: '2026-11-24 13:00:00',
    } })));
    vi.stubGlobal('fetch', send);
    const invoice = await wijayaCreate('show-1', 8000);
    const options = send.mock.calls[0]?.[1];
    expect(JSON.parse(options.body)).toMatchObject({ code_payment: 'QRIS', nominal: 8000, ref_id: 'show-1' });
    expect(invoice.amount).toBe(8000);
  });
  it('accepts paid only for the exact stored reference and amount', () => expect(verifyWijayaResult(paid, 'show-1', 8000, 'WPTRX1').paid).toBe(true));
  it('rejects another order', () => expect(verifyWijayaResult(paid, 'show-2', 8000, 'WPTRX1').paid).toBe(false));
  it('rejects another gateway transaction', () => expect(verifyWijayaResult(paid, 'show-1', 8000, 'WPTRX2').paid).toBe(false));
  it('rejects missing amounts', () => expect(verifyWijayaResult({ ...paid, data: { ...paid.data, total_bayar: undefined } }, 'show-1', 8000, 'WPTRX1').paid).toBe(false));
  it('rejects a surcharge for an 8000 invoice', () => expect(verifyWijayaResult({ ...paid, data: { ...paid.data, total_bayar: 8001 } }, 'show-1', 8000, 'WPTRX1').paid).toBe(false));
  it('does not fulfill a pending invoice', () => expect(verifyWijayaResult({ ...paid, status_pembayaran: 'pending' }, 'show-1', 8000, 'WPTRX1').paid).toBe(false));
  it('rejects sandbox fulfillment', () => expect(verifyWijayaResult({ ...paid, is_sandbox: true }, 'show-1', 8000, 'WPTRX1').paid).toBe(false));
  it('accepts documented webhook amount/status keys only with stored identity', () => expect(verifyWijayaResult({ status: 'paid', data: { ref_id: 'show-1', trx_reference: 'WPTRX1', total_dibayar: 8000 } }, 'show-1', 8000, 'WPTRX1').paid).toBe(true));
  it('rejects unsigned callbacks', () => expect(validWijayaSignature('', wijayaSignature('test', 'test', 'test'))).toBe(false));
  it('signature is reference-bound', () => expect(validWijayaSignature(wijayaSignature('test', 'test', 'one'), wijayaSignature('test', 'test', 'two'))).toBe(false));
  it('uses WIB for an unzoned gateway expiration', () => expect(wijayaExpiry('2026-11-24 13:00:00')).toBe('2026-11-24T06:00:00.000Z'));
  it('QRIS for show 8000 encodes exactly 8000', () => {
    const qr = '0002010102115204481453033605802ID5904TEST6007JAKARTA6304';
    const result = makeDynamicQris(qr + crc16ccitt(qr), 8000);
    expect(parseTlv(result).find(t => t.tag === '54')?.value).toBe('8000');
  });
});