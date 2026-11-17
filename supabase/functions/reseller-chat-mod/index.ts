import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { verifyReseller } from '../_shared/reseller-verify.ts';

// Moderasi chat oleh reseller dari Monitor Live: hanya menyentuh penonton biasa.
const schema = z.object({
  phone: z.string().min(3).max(32), pin: z.string().min(1).max(64),
  action: z.enum(['delete', 'block', 'unblock']),
  message_id: z.string().uuid(),
});
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const parsed = schema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return json({ ok: false, error: 'Data tidak valid' }, 400);
    const b = parsed.data;
    const db = createClient(Deno.env.get('SUPABASE_URL') || '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '');
    const rs = await verifyReseller(db, b.phone, b.pin);
    if (!rs) return json({ ok: false, error: 'Login reseller tidak valid' }, 403);
    const { data: msg } = await db.from('live_messages').select('id,browser_id,name,is_admin,sender_role').eq('id', b.message_id).maybeSingle();
    if (!msg) return json({ ok: false, error: 'Pesan tidak ditemukan' }, 404);
    if (msg.is_admin || msg.sender_role !== 'user') return json({ ok: false, error: 'Hanya pesan penonton biasa' }, 403);
    if (b.action === 'delete') {
      const { error } = await db.from('live_messages').delete().eq('id', msg.id);
      if (error) throw error;
    } else if (b.action === 'block') {
      const { data: ex } = await db.from('chat_blocks').select('id').eq('browser_id', msg.browser_id).maybeSingle();
      if (!ex) { const { error } = await db.from('chat_blocks').insert({ browser_id: msg.browser_id, last_name: msg.name, reason: `reseller:${rs.label || rs.phone}` }); if (error) throw error; }
    } else {
      const { error } = await db.from('chat_blocks').delete().eq('browser_id', msg.browser_id);
      if (error) throw error;
    }
    return json({ ok: true });
  } catch { return json({ ok: false, error: 'Tindakan gagal, coba lagi' }, 500); }
});
