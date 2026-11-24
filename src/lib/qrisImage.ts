// Membaca QRIS statis dari foto (di browser) dan mencocokkan foto QRIS galeri ke judul show.
import jsQR from 'jsqr';
import { normalizeName } from '@/lib/showImageMatch';

export function crc16ccitt(s: string): string {
  let crc = 0xffff;
  for (let i = 0; i < s.length; i++) {
    crc ^= s.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function tlv(s: string): Map<string, string> | null {
  const m = new Map<string, string>();
  let i = 0;
  while (i + 4 <= s.length) {
    const tag = s.slice(i, i + 2); const len = Number(s.slice(i + 2, i + 4));
    if (!Number.isFinite(len)) return null;
    const v = s.slice(i + 4, i + 4 + len); if (v.length !== len) return null;
    m.set(tag, v); i += 4 + len;
  }
  return i === s.length ? m : null;
}

export function isValidStaticQris(s: string): boolean {
  const t = String(s || '').trim();
  if (!t.startsWith('000201')) return false;
  const m = tlv(t);
  return !!m?.get('63') && crc16ccitt(t.slice(0, -4)) === m.get('63')!.toUpperCase();
}

/** Nama merchant (tag 59) untuk ditampilkan ke admin. */
export function qrisMerchant(s: string): string {
  return tlv(String(s || '').trim())?.get('59') || '';
}

async function decodeBlob(blob: Blob): Promise<string> {
  const bmp = await createImageBitmap(blob);
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h);
  const r = jsQR(img.data, w, h, { inversionAttempts: 'attemptBoth' });
  const text = String(r?.data || '').trim();
  if (!isValidStaticQris(text)) throw new Error('QRIS tidak terbaca dari foto. Pakai foto yang jelas dan tidak terpotong.');
  return text;
}

export const decodeQrisFile = (f: Blob) => decodeBlob(f);
export async function decodeQrisUrl(url: string): Promise<string> {
  const res = await fetch(url); if (!res.ok) throw new Error('Foto tidak bisa dibuka');
  return decodeBlob(await res.blob());
}

/** Foto galeri QRIS: nama diawali "qris", contoh "QRIS Pertaruhan Cinta 8000" → judul + harga. */
export function parseQrisImageName(name: string): { title: string; price: number } | null {
  const n = normalizeName(name);
  if (!/^qris\b/.test(n)) return null;
  const rest = n.replace(/^qris\s*/, '');
  const m = rest.match(/^(.*?)\s*(?:rp\s*)?(\d{3,7})$/);
  return m ? { title: m[1].trim(), price: Number(m[2]) } : { title: rest, price: 0 };
}

export const isQrisImageName = (name: string) => /^qris\b/.test(normalizeName(name));
