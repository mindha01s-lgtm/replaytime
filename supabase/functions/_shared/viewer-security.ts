export async function viewerBlocked(db: any, browser: string, user?: string | null, token?: string | null) {
  const conditions = [browser ? ['browser_id', browser] : null, user ? ['user_id', user] : null, token ? ['token_id', token] : null].filter(Boolean);
  for (const pair of conditions) {
    if (!pair) continue;
    const { data, error } = await db.from('viewer_security').select('browser_id').eq(pair[0], pair[1]).eq('blocked', true).limit(1);
    if (error) throw error;
    if (data?.length) return true;
  }
  return false;
}