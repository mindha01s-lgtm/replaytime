import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { verifyGrant } from '../_shared/stream-grant.ts';
import { viewerBlocked } from '../_shared/viewer-security.ts';
const schema = z.object({ grant: z.string().min(1).max(2048), browser_id: z.string().min(6).max(128), action: z.enum(['status', 'report']), kind: z.enum(['right_click','inspect_shortcut','screenshot_shortcut']).optional(), event_id: z.string().uuid().optional() });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) return json({ error: 'Data tidak valid' }, 400);
    const b = parsed.data;
    const grant = await verifyGrant(b.grant);
    if (!grant || grant.bid !== b.browser_id) return json({ error: 'Akses tidak valid' }, 403);
    const db = createClient(Deno.env.get('SUPABASE_URL') || '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '');
    const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    const { data: auth } = await db.auth.getUser(jwt);
    const uid = auth?.user?.id || null;
    if (uid) {
      const { data: admin } = await db.rpc('has_role', { _user_id: uid, _role: 'admin' });
      if (admin) return json({ blocked: false, count: 0, exempt: true });
    }
    const blocked = await viewerBlocked(db, b.browser_id, uid, grant.tid);
    const { data: current } = await db.from('viewer_security').select('strike_count,last_type').eq('browser_id', b.browser_id).maybeSingle();
    if (b.action === 'status' || blocked) return json({ blocked, count: current?.strike_count || 0, kind: current?.last_type || '' });
    if (!b.kind || !b.event_id) return json({ error: 'Jenis tindakan wajib' }, 400);
    let access = '', phone = '', name = '', email = '', kind = grant.kind || 'guest';
    if (grant.tid) {
      const table = grant.kind === 'membership' ? 'membership_tokens' : 'active_show_tokens';
      const { data: token } = await db.from(table).select('*').eq('id', grant.tid).maybeSingle();
      if (!token || token.revoked || (token.expires_at && Date.parse(token.expires_at) < Date.now())) return json({ error: 'Akses kedaluwarsa' }, 403);
      access = token.token || ''; name = token.label || ''; phone = grant.kind === 'membership' ? token.phone || '' : '';
      const { data: order } = await db.from('orders').select('user_phone,user_id').eq('access_token', access).limit(1).maybeSingle();
      if (order) phone = order.user_phone || phone;
      const owner = uid || order?.user_id;
      if (owner) {
        const { data: profile } = await db.from('profiles').select('phone,email,username').eq('user_id', owner).maybeSingle();
        phone = profile?.phone || phone; email = profile?.email || ''; name = profile?.username || name;
      }
    } else if (uid) {
      const { data: profile } = await db.from('profiles').select('phone,email,username').eq('user_id', uid).maybeSingle();
      phone = profile?.phone || ''; email = profile?.email || ''; name = profile?.username || '';
    }
    const { data, error } = await db.rpc('service_record_viewer_strike', { _browser: b.browser_id, _show: grant.sid || null, _user: uid, _token: grant.tid || null, _token_kind: kind, _access: access, _phone: phone, _email: email, _name: name, _kind: b.kind, _event: b.event_id });
    if (error) throw error;
    return json(data);
  } catch { return json({ error: 'Pencatatan belum tersedia, coba lagi' }, 503); }
});