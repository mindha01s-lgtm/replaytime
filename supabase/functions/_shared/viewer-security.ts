export async function viewerBlocked(db: any, browser: string, user?: string | null, token?: string | null) {
  const conditions = [browser ? ['browser_id', browser] : null, user ? ['user_id', user] : null, token ? ['token_id', token] : null].filter(Boolean);
  for (const pair of conditions) {
    if (!pair) continue;
    if (pair[0] === 'token_id') {
      // Shared/public tokens must not expel innocent viewers on other devices.
      const [show, member] = await Promise.all([
        db.from('active_show_tokens').select('max_devices').eq('id', token).maybeSingle(),
        db.from('membership_tokens').select('max_devices').eq('id', token).maybeSingle(),
      ]);
      if ((show.data?.max_devices ?? member.data?.max_devices ?? 2) > 1) continue;
    }
    let q = db.from('viewer_security').select('browser_id').eq(pair[0], pair[1]).eq('blocked', true);
    // Blok otomatis (3 peringatan) hanya untuk perangkat itu; akun/token ikut terblokir hanya bila admin memblokir manual.
    if (pair[0] !== 'browser_id') q = q.not('blocked_by', 'is', null);
    const { data, error } = await q.limit(1);
    if (error) throw error;
    if (data?.length) return true;
  }
  return false;
}