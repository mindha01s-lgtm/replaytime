import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { isRequestBlocked } from '../_shared/user-block.ts';
import { purchasePhoneError } from '../_shared/purchase-phone.ts';

Deno.serve(async (req) => {
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
    status, headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const body = await req.json().catch(() => ({}));
    const db = createClient(Deno.env.get('SUPABASE_URL') || '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '');
    if (body.action === 'purchase') {
      const error = await purchasePhoneError(db, req, String(body.phone || ''), body.require_own === true);
      if (error) return json({ blocked: false, purchase_error: error });
    }
    // Never accept a caller-supplied account/phone: identity comes from auth or stored token owners.
    const blocked = await isRequestBlocked(db, req, {
      browser: body.browser_id, tokens: [body.token, body.mtoken, body.btoken], password: body.password,
      phone: body.action === 'purchase' ? body.phone : undefined,
    });
    return json({ blocked });
  } catch {
    return json({ error: 'access_check_unavailable' }, 503);
  }
});