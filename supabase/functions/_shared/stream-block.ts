export async function streamBlocked(db: any, claims: { bid?: string; tid?: string }): Promise<boolean> {
  const { data, error } = await db.rpc('service_stream_blocked', {
    _browser: claims.bid || '', _token_id: claims.tid || null,
  });
  if (error) throw error;
  return data === true;
}