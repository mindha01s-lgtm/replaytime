import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { db, routerVerifyPaid } from '../_shared/payment-router.ts';
import { wijayaSignature, validWijayaSignature } from '../_shared/wijayapay-rules.ts';
import { queuePaidSweep } from '../_shared/telegram-admin.ts';

const Body = z.object({ status: z.string().max(30), data: z.object({
  ref_id: z.string().min(1).max(100), trx_reference: z.string().min(1).max(100),
  total_dibayar: z.coerce.number().int().positive(),
}) });
const J = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
});
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return J({ error: 'method_not_allowed' }, 405);
  try {
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return J({ error: 'invalid_input' }, 400);
    const { data: tx, status } = parsed.data;
    const merchant = Deno.env.get('WIJAYAPAY_MERCHANT_CODE');
    const key = Deno.env.get('WIJAYAPAY_API_KEY');
    if (!merchant || !key) return J({ error: 'not_configured' }, 503);
    if (!validWijayaSignature(req.headers.get('X-Signature') || '', wijayaSignature(merchant, key, tx.ref_id))) {
      return J({ error: 'invalid_signature' }, 401);
    }
    if (status.toLowerCase() !== 'paid') return J({ status: true, ignored: true });
    const { data: invoice, error } = await db().from('payment_unique_amounts').select('*').eq('order_ref', tx.ref_id).maybeSingle();
    if (error || !invoice) return J({ error: 'reference_not_ready' }, 503);
    if (invoice.provider !== 'wijayapay' || invoice.matched_ref !== tx.trx_reference || invoice.base_amount !== tx.total_dibayar) {
      return J({ error: 'payment_mismatch' }, 400);
    }
    // Do not trust paid in the callback: retrieve the existing invoice's status.
    const result = await routerVerifyPaid(tx.ref_id, invoice.base_amount, async () => ({ paid: false, status: 'wrong_provider' }));
    if (!result.paid) return J({ error: 'payment_not_verified' }, 503);
    // Reuse the exact existing approval/credential/coin rules rather than a parallel fulfillment path.
    const [{ data: order }, { data: membership }, { data: bill }] = await Promise.all([
      db().from('orders').select('id').eq('pakasir_order_id', tx.ref_id).maybeSingle(),
      db().from('membership_orders').select('id').eq('pakasir_order_id', tx.ref_id).maybeSingle(),
      db().from('reseller_bills').select('id').eq('pakasir_order_id', tx.ref_id).maybeSingle(),
    ]);
    if (bill) {
      const { error: billError } = await db().rpc('mark_reseller_bill_paid', { _bill_id: bill.id });
      if (billError) return J({ error: 'fulfillment_retry' }, 503);
    } else {
      const id = order?.id || membership?.id;
      if (!id) return J({ error: 'order_not_ready' }, 503);
      const { data: settled, error: settleError } = await db().functions.invoke('check-pakasir-status', { body: { order_id: id } });
      if (settleError || !settled?.ok || !['paid', 'awaiting_approval', 'rejected'].includes(settled.status)) {
        return J({ error: 'fulfillment_retry' }, 503);
      }
    }
    queuePaidSweep();
    return J({ status: true });
  } catch { return J({ error: 'webhook_retry' }, 503); }
});