// Verifikasi login reseller (nomor + PIN) di server untuk monitor live & moderasi chat.
export type ResellerIdentity = { phone: string; label: string };
export async function verifyReseller(db: any, phone: unknown, pin: unknown): Promise<ResellerIdentity | null> {
  const p = String(phone || '').trim().slice(0, 32);
  const k = String(pin || '').trim().slice(0, 64);
  if (!p || !k) return null;
  const ident = `reseller:${p}`;
  const { data: lock } = await db.rpc('check_login_lock', { _identifier: ident });
  if (lock === true || (Array.isArray(lock) && lock[0]?.locked)) return null;
  const { data: rows } = await db.rpc('reseller_login', { _phone: p, _pin: k });
  const row = Array.isArray(rows) ? rows[0] : rows;
  if (!row?.ok) { await db.rpc('record_login_attempt', { _identifier: ident, _success: false }); return null; }
  return { phone: String(row.phone || p), label: String(row.label || '') };
}
