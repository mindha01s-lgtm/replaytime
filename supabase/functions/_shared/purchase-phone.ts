export async function purchasePhoneError(db: any, req: Request, phone: string, requireOwn = false): Promise<string | null> {
  let uid: string | null = null;
  const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (jwt) {
    const { data } = await db.auth.getUser(jwt);
    uid = data?.user?.id || null;
  }
  const { data, error } = await db.rpc('service_purchase_error', {
    _user_id: uid, _phone: phone, _require_own: requireOwn,
  });
  if (error) throw error;
  return typeof data === 'string' ? data : null;
}