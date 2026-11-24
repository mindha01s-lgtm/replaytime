import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { db, getChoice, getState, providerReady, PROVIDERS } from '../_shared/payment-router.ts';
import { wijayaConfigured } from '../_shared/wijayapay.ts';
const J = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('status') }),
  z.object({ action: z.literal('set_choice'), primary: z.enum(['pakasir', 'wijayapay']), backup: z.enum(['none', 'pakasir', 'wijayapay']) }),
  z.object({ action: z.literal('test'), provider: z.enum(['pakasir', 'wijayapay']) }),
]);
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const auth = req.headers.get('Authorization') || '';
    if (!auth.startsWith('Bearer ')) return J({ error: 'unauthorized' }, 401);
    const client = createClient(Deno.env.get('SUPABASE_URL') || '', Deno.env.get('SUPABASE_ANON_KEY') || '', { global: { headers: { Authorization: auth } } });
    const { data: claims } = await client.auth.getClaims(auth.slice(7));
    const uid = claims?.claims?.sub;
    if (!uid) return J({ error: 'unauthorized' }, 401);
    const { data: role, error: roleError } = await db().from('user_roles').select('role').eq('user_id', uid).eq('role', 'admin').maybeSingle();
    if (roleError || !role) return J({ error: 'forbidden' }, 403);
    const parsed = Body.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return J({ error: 'invalid_input' }, 400);
    const body = parsed.data;
    if (body.action === 'set_choice') {
      if (body.primary === body.backup) return J({ error: 'Utama dan cadangan tidak boleh sama.' }, 400);
      for (const provider of [body.primary, body.backup]) {
        if (provider === 'none') continue;
        const why = await providerReady(provider as 'pakasir' | 'wijayapay');
        if (why) return J({ error: why }, 400);
      }
      const now = new Date().toISOString();
      const { error } = await db().from('site_settings').upsert([
        { key: 'payment_primary', value: body.primary, updated_at: now },
        { key: 'payment_backup', value: body.backup, updated_at: now },
      ], { onConflict: 'key' });
      if (error) return J({ error: 'Pilihan pembayaran gagal disimpan.' }, 500);
    } else if (body.action === 'test') {
      const why = await providerReady(body.provider);
      return J({ ok: !why, error: why });
    }
    const choice = await getChoice();
    const state = await getState();
    const { data: recent, error } = await db().from('payment_unique_amounts')
      .select('order_ref,provider,unique_amount,created_at,paid_at,fallback_used').order('created_at', { ascending: false }).limit(15);
    if (error) return J({ error: 'Riwayat pembayaran gagal dibaca.' }, 500);
    return J({ ok: true, choice, providers: PROVIDERS, states: { wijayapay: { ...state, configured: wijayaConfigured() } },
      pakasir_configured: !!(Deno.env.get('PAKASIR_API_KEY') && Deno.env.get('PAKASIR_PROJECT_SLUG')), recent: recent || [] });
  } catch (e) { return J({ error: (e as Error).message || 'Layanan pembayaran gagal.' }, 500); }
});
