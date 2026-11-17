// Saklar pusat WhatsApp (site_settings.wa_enabled). Default NONAKTIF: tanpa nilai 'true'
// semua pengiriman/validasi Fonnte dilewati dan fungsi tidak mendapat token.
let cached: { on: boolean; at: number } | null = null;
export async function waEnabled(): Promise<boolean> {
  if (cached && Date.now() - cached.at < 30_000) return cached.on;
  try {
    const url = Deno.env.get('SUPABASE_URL'); const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const res = await fetch(`${url}/rest/v1/site_settings?key=eq.wa_enabled&select=value`, { headers: { apikey: key || '', Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(4000) });
    const rows = res.ok ? await res.json() : [];
    cached = { on: rows?.[0]?.value === 'true', at: Date.now() };
  } catch { cached = { on: false, at: Date.now() }; }
  return cached.on;
}
/** Token Fonnte hanya bila WhatsApp diaktifkan admin; selain itu undefined. */
export async function waToken(): Promise<string | undefined> {
  return (await waEnabled()) ? Deno.env.get('FONNTE_TOKEN') : undefined;
}
