// Panel admin: pilih jalur pembayaran Utama/Cadangan, sambungkan GoBiz (GoPay Merchant) via OTP, atur QRIS statis.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { db, getChoice, getState, setState, providerReady, gobizRequestOtp, gobizVerifyOtp, PROVIDERS } from '../_shared/payment-router.ts';
import { isValidStaticQris } from '../_shared/qris-dynamic.ts';
import { paynotifConfigured } from '../_shared/paynotif-client.ts';

const J = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('status') }),
  z.object({ action: z.literal('set_choice'), primary: z.enum(['pakasir', 'gobiz', 'paynotif']), backup: z.enum(['none', 'pakasir', 'gobiz', 'paynotif']) }),
  z.object({ action: z.literal('set_static_qr'), provider: z.enum(['gobiz', 'paynotif']), static_qr: z.string().max(1000) }),
  z.object({ action: z.literal('gobiz_otp'), phone: z.string().regex(/^62\d{8,14}$/) }),
  z.object({ action: z.literal('gobiz_verify'), otp: z.string().regex(/^\d{4,8}$/) }),
  z.object({ action: z.literal('gobiz_logout') }),
  z.object({ action: z.literal('test'), provider: z.enum(['pakasir', 'gobiz', 'paynotif']) }),
]);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const auth = req.headers.get('Authorization') || '';
    if (!auth.startsWith('Bearer ')) return J({ error: 'unauthorized' }, 401);
    const uc = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
    const { data: cl } = await uc.auth.getClaims(auth.slice(7));
    const uid = cl?.claims?.sub;
    if (!uid) return J({ error: 'unauthorized' }, 401);
    const { data: role } = await db().from('user_roles').select('role').eq('user_id', uid).eq('role', 'admin').maybeSingle();
    if (!role) return J({ error: 'forbidden' }, 403);

    const parsed = Body.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return J({ error: 'invalid_input', detail: parsed.error.flatten().fieldErrors }, 400);
    const b = parsed.data;

    if (b.action === 'set_choice') {
      if (b.primary === b.backup) return J({ error: 'Utama dan cadangan tidak boleh sama' }, 400);
      for (const [k, v] of [['payment_primary', b.primary], ['payment_backup', b.backup]]) {
        await db().from('site_settings').upsert({ key: k, value: v, updated_at: new Date().toISOString() }, { onConflict: 'key' });
      }
    } else if (b.action === 'set_static_qr') {
      const qr = b.static_qr.trim();
      if (qr && !isValidStaticQris(qr)) return J({ error: 'Kode QRIS tidak valid. Tempel teks QRIS lengkap yang diawali 000201.' }, 400);
      const st = await getState(b.provider);
      await setState(b.provider, { config: { ...(st.config || {}), static_qr: qr } });
    } else if (b.action === 'gobiz_otp') {
      const d = await gobizRequestOtp(b.phone).catch((e) => ({ success: false, message: String(e) }));
      const otp_token = d?.data?.otp_token || d?.otp_token; const session_id = d?.data?.session_id || d?.session_id;
      if (!otp_token) return J({ error: d?.message || 'Gagal mengirim OTP' }, 502);
      const st = await getState('gobiz');
      await setState('gobiz', { config: { ...(st.config || {}), phone: b.phone, otp_token, session_id } });
      return J({ ok: true, message: 'OTP dikirim via SMS ke nomor GoBiz' });
    } else if (b.action === 'gobiz_verify') {
      const st = await getState('gobiz');
      const c = st.config || {};
      if (!c.otp_token) return J({ error: 'Kirim OTP dulu' }, 400);
      const d = await gobizVerifyOtp(b.otp, c.otp_token, c.session_id || '').catch((e) => ({ success: false, message: String(e) }));
      const s = d?.data || d || {};
      if (!s.access_token || !s.merchant_id) return J({ error: d?.message || 'OTP salah atau akun bukan GoPay Merchant' }, 400);
      await setState('gobiz', { status: 'connected', last_error: null, last_ok_at: new Date().toISOString(), config: { ...c, otp_token: null, session_id: null, access_token: s.access_token, refresh_token: s.refresh_token || '', merchant_id: String(s.merchant_id), merchant_name: s.merchant_name || s.name || '' } });
    } else if (b.action === 'gobiz_logout') {
      const st = await getState('gobiz');
      await setState('gobiz', { status: 'unconfigured', config: { static_qr: st.config?.static_qr || '' } });
    } else if (b.action === 'test') {
      const why = await providerReady(b.provider);
      return J({ ok: !why, error: why });
    }

    const choice = await getChoice();
    const states: Record<string, unknown> = {};
    for (const p of ['gobiz', 'paynotif'] as const) {
      const s = await getState(p);
      states[p] = {
        status: s.status, last_ok_at: s.last_ok_at, last_error: s.last_error,
        static_qr_set: !!s.config?.static_qr, connected: p === 'gobiz' ? !!s.config?.access_token : paynotifConfigured((name) => Deno.env.get(name)),
        merchant_id: p === 'gobiz' ? (s.config?.merchant_id || '') : undefined,
        merchant_name: p === 'gobiz' ? (s.config?.merchant_name || '') : undefined,
        phone: p === 'gobiz' ? (s.config?.phone || '') : undefined,
        otp_pending: p === 'gobiz' ? !!s.config?.otp_token : undefined,
      };
    }
    const { data: recent } = await db().from('payment_unique_amounts').select('order_ref,provider,unique_amount,created_at,paid_at,fallback_used').order('created_at', { ascending: false }).limit(15);
    return J({ ok: true, choice, providers: PROVIDERS, states, pakasir_configured: !!Deno.env.get('PAKASIR_API_KEY'), recent: recent || [] });
  } catch (e) {
    return J({ error: String((e as Error).message || e) }, 500);
  }
});
