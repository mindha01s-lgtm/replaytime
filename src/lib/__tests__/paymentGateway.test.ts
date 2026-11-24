import { describe, it, expect } from 'vitest';
import { makeDynamicQris, isValidStaticQris, crc16ccitt } from '../../../supabase/functions/_shared/qris-dynamic';
import { orderProviders } from '../../../supabase/functions/_shared/payment-match';

function staticQr() {
  const body = '00020101021126570011ID.DANA.WWW011893600915000000000102090000000010303UMI51440014ID.CO.QRIS.WWW0215ID10000000000010303UMI5204481453033605802ID5910TOKO TESTS6007JAKARTA61051234562070703A016304';
  return body + crc16ccitt(body);
}

describe('QRIS dinamis', () => {
  it('CRC16 standar: "123456789" = 29B1', () => expect(crc16ccitt('123456789')).toBe('29B1'));
  it('menyuntik nominal dan tetap valid', () => {
    const q = makeDynamicQris(staticQr(), 15204);
    expect(q).toContain('540515204');
    expect(q.startsWith('000201010212')).toBe(true);
    expect(isValidStaticQris(q)).toBe(true);
  });
  it('menolak QRIS rusak', () => expect(isValidStaticQris(staticQr().slice(0, -1) + '0')).toBe(false));
});

describe('Utama/Cadangan', () => {
  it('urutan utama lalu cadangan', () => expect(orderProviders('wijayapay', 'pakasir')).toEqual(['wijayapay', 'pakasir']));
  it('cadangan none hanya utama', () => expect(orderProviders('wijayapay', 'none')).toEqual(['wijayapay']));
  it('pilihan sama tidak diulang', () => expect(orderProviders('wijayapay', 'wijayapay')).toEqual(['wijayapay']));
  it('pilihan tak dikenal jatuh ke Pakasir', () => expect(orderProviders('x', 'none')).toEqual(['pakasir']));
});
