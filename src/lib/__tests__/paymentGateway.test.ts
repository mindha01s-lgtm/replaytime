import { describe, it, expect } from 'vitest';
import { makeDynamicQris, isValidStaticQris, crc16ccitt } from '../../../supabase/functions/_shared/qris-dynamic';
import { orderProviders, matchGobiz, matchPaynotif } from '../../../supabase/functions/_shared/payment-match';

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
  it('urutan utama lalu cadangan', () => expect(orderProviders('gobiz', 'paynotif')).toEqual(['gobiz', 'paynotif']));
  it('cadangan none hanya utama', () => expect(orderProviders('paynotif', 'none')).toEqual(['paynotif']));
  it('pilihan sama tidak diulang', () => expect(orderProviders('gobiz', 'gobiz')).toEqual(['gobiz']));
  it('pilihan tak dikenal jatuh ke Pakasir', () => expect(orderProviders('x', 'none')).toEqual(['pakasir']));
});

describe('Pencocokan pembayaran', () => {
  const since = '2026-11-24T02:00:00Z';
  it('GoBiz: nominal sama, sukses, setelah pesanan', () => {
    const tx = [{ amount: 15204, status: 'success', time: '2026-11-24T02:03:00Z', transactionId: 'A' }];
    expect(matchGobiz(tx, 15204, since, new Set())?.transactionId).toBe('A');
  });
  it('GoBiz: transaksi yang sudah dipakai ditolak', () => {
    const tx = [{ amount: 15204, status: 'success', time: '2026-11-24T02:03:00Z', transactionId: 'A' }];
    expect(matchGobiz(tx, 15204, since, new Set(['A']))).toBeUndefined();
  });
  it('GoBiz: transaksi sebelum pesanan ditolak', () => {
    const tx = [{ amount: 15204, status: 'success', time: '2026-11-24T01:00:00Z', transactionId: 'B' }];
    expect(matchGobiz(tx, 15204, since, new Set())).toBeUndefined();
  });
  it('PayNotif: nominal beda ditolak', () => {
    expect(matchPaynotif([{ amount: 15205, created_at: '2026-11-24T02:01:00Z' }], 15204, since)).toBeUndefined();
    expect(matchPaynotif([{ amount: 15204, created_at: '2026-11-24T02:01:00Z' }], 15204, since)).toBeTruthy();
  });
});
