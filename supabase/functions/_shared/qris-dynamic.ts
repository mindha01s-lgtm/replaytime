// Ubah QRIS statis menjadi QRIS dinamis dengan nominal terkunci (EMVCo tag 54 + CRC16-CCITT).
export function crc16ccitt(s: string): string {
  let crc = 0xffff;
  for (let i = 0; i < s.length; i++) {
    crc ^= s.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function parseTlv(s: string): { tag: string; value: string }[] {
  const out: { tag: string; value: string }[] = [];
  let i = 0;
  while (i + 4 <= s.length) {
    const tag = s.slice(i, i + 2);
    const len = Number(s.slice(i + 2, i + 4));
    if (!Number.isFinite(len)) throw new Error('invalid_qris');
    const value = s.slice(i + 4, i + 4 + len);
    if (value.length !== len) throw new Error('invalid_qris');
    out.push({ tag, value });
    i += 4 + len;
  }
  if (i !== s.length) throw new Error('invalid_qris');
  return out;
}

export function isValidStaticQris(s: string): boolean {
  try {
    const t = String(s || '').trim();
    if (!t.startsWith('000201')) return false;
    const items = parseTlv(t);
    const crc = items.find((x) => x.tag === '63');
    if (!crc) return false;
    return crc16ccitt(t.slice(0, -4)) === crc.value.toUpperCase();
  } catch { return false; }
}

export function makeDynamicQris(staticQr: string, amount: number): string {
  const amt = Math.floor(Number(amount));
  if (!Number.isFinite(amt) || amt <= 0) throw new Error('invalid_amount');
  const items = parseTlv(String(staticQr || '').trim()).filter((x) => x.tag !== '63' && x.tag !== '54');
  const pi = items.find((x) => x.tag === '01');
  if (pi) pi.value = '12'; else items.splice(1, 0, { tag: '01', value: '12' });
  items.push({ tag: '54', value: String(amt) });
  items.sort((a, b) => Number(a.tag) - Number(b.tag));
  const body = items.map((x) => x.tag + String(x.value.length).padStart(2, '0') + x.value).join('') + '6304';
  return body + crc16ccitt(body);
}
