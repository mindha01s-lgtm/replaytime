import { describe, it, expect } from 'vitest';
import { parseQrisImageName, isValidStaticQris, crc16ccitt } from '@/lib/qrisImage';

describe('QRIS foto galeri', () => {
  it('membaca judul dan harga dari nama foto', () => {
    expect(parseQrisImageName('QRIS-Pertaruhan-Cinta-8000')).toEqual({ title: 'pertaruhan cinta', price: 8000 });
    expect(parseQrisImageName('qris_cara meminum ramune rp10000')).toEqual({ title: 'cara meminum ramune', price: 10000 });
  });
  it('mengabaikan foto yang bukan QRIS', () => {
    expect(parseQrisImageName('pertaruhan-cinta')).toBeNull();
  });
  it('memeriksa CRC QRIS', () => {
    const body = '00020101021126080004TEST5204000053033605802ID5904SHOP6007JAKARTA6304';
    expect(isValidStaticQris(body + crc16ccitt(body))).toBe(true);
    expect(isValidStaticQris(body + '0000')).toBe(false);
  });
});
