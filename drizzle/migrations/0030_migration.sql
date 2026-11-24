CREATE OR REPLACE FUNCTION public.service_approve_coin_proof(_proof_id uuid)
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE p public.membership_payment_proofs%ROWTYPE; o public.orders%ROWTYPE; bal integer;
BEGIN
 SELECT * INTO p FROM public.membership_payment_proofs WHERE id=_proof_id FOR UPDATE;
 IF NOT FOUND OR p.show_order_id IS NULL THEN RAISE EXCEPTION 'proof_not_found'; END IF;
 SELECT * INTO o FROM public.orders WHERE id=p.show_order_id FOR UPDATE;
 IF NOT FOUND OR o.kind<>'coin_topup' THEN RAISE EXCEPTION 'not_coin_topup'; END IF;
 -- Bukti bisa dikirim saat QRIS masih menunggu (pending) maupun lewat tombol bukti (awaiting_approval).
 IF o.status NOT IN ('pending','awaiting_approval','paid') OR p.review_status='rejected' THEN RAISE EXCEPTION 'payment_not_ready'; END IF;
 UPDATE public.membership_payment_proofs SET handled=true,review_status='approved' WHERE id=p.id;
 UPDATE public.orders SET status='paid',paid_at=coalesce(paid_at,now()),updated_at=now() WHERE id=o.id;
 SELECT c.new_balance INTO bal FROM public.credit_coin_topup_order(o.id) c;
 RETURN bal;
END $function$;