import { isRequestBlocked } from '../_shared/user-block.ts';
// Mode gratis: menerbitkan kredensial playback IDN untuk halaman /free.
// - Hanya aktif bila admin menyalakan `free_mode_enabled` dan show cocok dengan `free_show_id`.
// - Terikat sidik jari perangkat (fingerprint) dan hanya berlaku 30 menit.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { GRANT_TTL_FREE, signGrant } from '../_shared/stream-grant.ts';
import { cors, generateApiToken, PLAYBACK_URL, X_SEC_KEY, X_TOKEN_ID } from '../_shared/idn-credentials.ts';

// Pilihan server untuk halaman gratis (sama seperti berbayar), mengikuti saklar admin.
// deno-lint-ignore no-explicit-any
function freeServers(show: any): { label: string; url: string }[] {
  const out: { label: string; url: string }[] = [];
  const direct = (u: unknown) => /^https?:\/\//i.test(String(u || '').trim());
  const main = String(show.live_url || '').trim();
  if (direct(main) && (show.live_type || 'm3u8') === 'm3u8') out.push({ label: 'Player Utama', url: main });
  const s2 = String(show.server2_url || '').trim();
  const s3 = String(show.server3_url || '').trim();
  if (show.server2_enabled !== false && direct(s2)) out.push({ label: 'Server 2', url: s2 });
  if (show.server3_enabled !== false && direct(s3) && s3 !== s2) out.push({ label: 'Server 3', url: s3 });
  return out;
}

Deno.serve(async (req) => {
  const corsHeaders = cors(req.headers.get('origin'));
  const json = (b: unknown, status = 200) =>
    new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const body = await req.json().catch(() => ({}));
    const showId = String(body?.showId || '').trim();
    const fingerprint = String(body?.fingerprint || '').trim();
    const browser = String(body?.browser_id || fingerprint).trim();
    if (browser.length < 6 || browser.length > 128) return json({ error: 'fingerprint_required' }, 400);
    if (!fingerprint || fingerprint.length < 8 || fingerprint.length > 200) {
      return json({ error: 'fingerprint_required' }, 400);
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    if (await isRequestBlocked(supabase, req, { browser })) return json({ error: "blocked" }, 403);

    const { data: settings } = await supabase
      .from('site_settings').select('key,value')
      .in('key', ['free_mode_enabled', 'free_show_id', 'free_duration_minutes', 'free_started_at']);
    // Halaman gratis tidak memakai peringatan/strike perekaman, jadi tidak dicek di sini.
    const map = Object.fromEntries((settings || []).map((s: any) => [s.key, String(s.value || '')]));
    if (map.free_mode_enabled !== 'true') return json({ error: 'free_off' }, 403);

    // Durasi siaran gratis (menit). 0 / kosong = tanpa batas.
    const durationMin = Number(map.free_duration_minutes) || 0;
    const startedMs = map.free_started_at ? new Date(map.free_started_at).getTime() : 0;
    const endsMs = durationMin > 0 && Number.isFinite(startedMs) && startedMs > 0
      ? startedMs + durationMin * 60 * 1000
      : 0;
    if (endsMs && Date.now() >= endsMs) {
      // Waktu habis → matikan mode gratis otomatis agar endpoint benar-benar tertutup.
      await supabase.from('site_settings').update({ value: 'false' }).eq('key', 'free_mode_enabled');
      return json({ error: 'free_ended' }, 403);
    }

    const freeShowId = map.free_show_id || '';
    if (!freeShowId) return json({ error: 'free_off' }, 403);
    if (showId && showId !== freeShowId) return json({ error: 'free_show_mismatch' }, 403);


    const { data: blk } = await supabase
      .from('blocked_browsers').select('id').eq('browser_id', fingerprint).eq('unblocked', false).maybeSingle();
    if (blk) return json({ error: 'blocked' }, 403);

    const { data: show } = await supabase
      .from('active_shows')
      .select('id,title,is_active,is_live,live_auto_schedule,show_date,show_time,idn_show_id,live_hold_until,live_url,live_type,server2_url,server3_url,server2_enabled,server3_enabled')
      .eq('id', freeShowId).maybeSingle();
    if (!show || !show.is_active) return json({ error: 'free_off' }, 403);

    const idn = String(show.idn_show_id || '');
    if (!idn) return json({ error: 'idn_belum_diatur' }, 409);

    // Window otomatis hanya berlaku jika toggle jadwal show diaktifkan admin.
    const autoLiveNow = (() => {
      if (!show.live_auto_schedule) return false;
      if (!show.show_date || !show.show_time) return false;
      const startMs = new Date(`${show.show_date}T${String(show.show_time).slice(0, 8)}+07:00`).getTime();
      if (!Number.isFinite(startMs)) return false;
      const now = Date.now();
      return now >= startMs - 20 * 60 * 1000 && now <= startMs + 8 * 3600 * 1000;
    })();
    const held = show.live_hold_until && new Date(show.live_hold_until).getTime() > Date.now();
    if (held || (!show.is_live && !autoLiveNow)) return json({ error: 'belum_live', title: show.title }, 409);

    const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim();
    const expiresAt = new Date(Date.now() + GRANT_TTL_FREE * 1000).toISOString();
    await supabase.from('free_sessions').insert({
      fingerprint,
      show_id: show.id,
      ip,
      user_agent: (req.headers.get('user-agent') || '').slice(0, 300),
      expires_at: expiresAt,
    });

    const xApiToken = await generateApiToken(idn);
    return json({
      grant: await signGrant({ sid: show.id, idn, bid: browser, kind: 'free' }, GRANT_TTL_FREE),
      title: show.title,
      xShowId: idn,
      xTokenId: X_TOKEN_ID,
      xSecKey: X_SEC_KEY,
      xApiToken,
      playbackUrl: PLAYBACK_URL,
      expiresIn: GRANT_TTL_FREE,
      expiresAt,
      showId: show.id,
      freeEndsAt: endsMs ? new Date(endsMs).toISOString() : null,
      servers: freeServers(show),

    });
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
