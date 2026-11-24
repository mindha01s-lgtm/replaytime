import { describe, it, expect } from 'vitest';
import { validWijayaSignature, verifyWijayaResult, wijayaExpiry, wijayaSignature } from '../../../supabase/functions/_shared/wijayapay-rules';
import { makeDynamicQris, crc16ccitt, parseTlv } from '../../../supabase/functions/_shared/qris-dynamic';

const paid = { status_pembayaran: 'paid', data: { ref_id: 'show-1', trx_reference: 'WPTRX1', total_bayar: 8000 } };
describe('WijayaPay strict invoices', () => {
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