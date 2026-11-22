CREATE OR REPLACE FUNCTION public.service_purchase_error(_user_id uuid DEFAULT NULL,_phone text DEFAULT '',_require_own boolean DEFAULT false) RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE ph text:=public.norm_phone(_phone); own text;
BEGIN
 IF ph<>'' AND (EXISTS(SELECT 1 FROM public.site_settings WHERE key IN ('owner_wa_number','admin_wa_phone','admin_phone') AND public.norm_phone(value)=ph) OR EXISTS(SELECT 1 FROM public.profiles p JOIN public.user_roles r ON r.user_id=p.user_id WHERE r.role='admin' AND public.norm_phone(p.phone)=ph)) THEN RETURN 'admin_phone_reserved'; END IF;
 IF _require_own THEN
  IF _user_id IS NULL THEN RETURN 'unauthorized'; END IF;
  SELECT public.norm_phone(phone) INTO own FROM public.profiles WHERE user_id=_user_id;
  IF coalesce(own,'')='' THEN RETURN 'profile_phone_required'; END IF;
  IF ph IS DISTINCT FROM own THEN RETURN 'phone_mismatch'; END IF;
 END IF;
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.service_purchase_error(uuid,text,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.service_purchase_error(uuid,text,boolean) TO service_role;
CREATE OR REPLACE FUNCTION public.guard_blocked_purchase() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE err text;
BEGIN
 IF TG_TABLE_NAME='orders' THEN
  IF public.service_buyer_blocked(NEW.user_id, NEW.user_phone) THEN RAISE EXCEPTION 'buyer_blocked' USING ERRCODE='42501'; END IF;
  err:=public.service_purchase_error(NEW.user_id,NEW.user_phone,NEW.kind='coin_topup' OR (NEW.amount=0 AND NEW.coin_amount>0));
 ELSIF TG_TABLE_NAME='membership_orders' THEN
  IF public.service_buyer_blocked(NEW.user_id, NEW.phone, NEW.email) THEN RAISE EXCEPTION 'buyer_blocked' USING ERRCODE='42501'; END IF;
  err:=public.service_purchase_error(NEW.user_id,NEW.phone,NEW.kind='coins');
 ELSIF TG_TABLE_NAME='coin_balances' AND NEW.balance<OLD.balance THEN
  IF public.service_buyer_blocked(NEW.user_id) THEN RAISE EXCEPTION 'buyer_blocked' USING ERRCODE='42501'; END IF;
 END IF;
 IF err IS NOT NULL THEN RAISE EXCEPTION '%',err USING ERRCODE='42501'; END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.guard_reserved_profile_phone() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF NOT public.has_role(NEW.user_id,'admin') AND public.service_purchase_error(NEW.user_id,NEW.phone,false)='admin_phone_reserved' THEN RAISE EXCEPTION 'admin_phone_reserved'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER reserved_profile_phone BEFORE INSERT OR UPDATE OF phone ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.guard_reserved_profile_phone();
CREATE OR REPLACE FUNCTION public.credit_coin_topup_order(_order_id uuid) RETURNS TABLE(new_balance integer, already_credited boolean) LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o public.orders%ROWTYPE;
BEGIN
 SELECT * INTO o FROM public.orders WHERE id=_order_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'order_not_found'; END IF;
 IF o.kind<>'coin_topup' OR o.user_id IS NULL OR coalesce(o.coin_amount,0)<=0 THEN RAISE EXCEPTION 'invalid_coin_order'; END IF;
 IF EXISTS(SELECT 1 FROM public.coin_transactions WHERE related_order_id=o.id AND reason='topup' AND delta>0) THEN
  SELECT coalesce(balance,0) INTO new_balance FROM public.coin_balances WHERE user_id=o.user_id;
  already_credited:=true; RETURN NEXT; RETURN;
 END IF;
 IF o.status<>'paid' OR NOT EXISTS(SELECT 1 FROM public.membership_payment_proofs WHERE show_order_id=o.id AND review_status='approved') THEN RAISE EXCEPTION 'admin_approval_required'; END IF;
 IF public.service_buyer_blocked(o.user_id,o.user_phone) OR public.service_purchase_error(o.user_id,o.user_phone,true) IS NOT NULL THEN RAISE EXCEPTION 'buyer_not_eligible'; END IF;
 INSERT INTO public.coin_balances(user_id,balance) VALUES(o.user_id,o.coin_amount) ON CONFLICT(user_id) DO UPDATE SET balance=public.coin_balances.balance+o.coin_amount,updated_at=now() RETURNING balance INTO new_balance;
 INSERT INTO public.coin_transactions(user_id,delta,reason,meta,related_order_id) VALUES(o.user_id,o.coin_amount,'topup',jsonb_build_object('source','admin_approved_topup'),o.id);
 already_credited:=false; RETURN NEXT;
END $$;
REVOKE ALL ON FUNCTION public.credit_coin_topup_order(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.credit_coin_topup_order(uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.service_approve_coin_proof(_proof_id uuid) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p public.membership_payment_proofs%ROWTYPE; o public.orders%ROWTYPE; bal integer;
BEGIN
 SELECT * INTO p FROM public.membership_payment_proofs WHERE id=_proof_id FOR UPDATE;
 IF NOT FOUND OR p.show_order_id IS NULL THEN RAISE EXCEPTION 'proof_not_found'; END IF;
 SELECT * INTO o FROM public.orders WHERE id=p.show_order_id FOR UPDATE;
 IF NOT FOUND OR o.kind<>'coin_topup' THEN RAISE EXCEPTION 'not_coin_topup'; END IF;
 IF o.status NOT IN ('awaiting_approval','paid') OR p.review_status='rejected' THEN RAISE EXCEPTION 'payment_not_ready'; END IF;
 UPDATE public.membership_payment_proofs SET handled=true,review_status='approved' WHERE id=p.id;
 UPDATE public.orders SET status='paid',paid_at=coalesce(paid_at,now()),updated_at=now() WHERE id=o.id;
 SELECT c.new_balance INTO bal FROM public.credit_coin_topup_order(o.id) c;
 RETURN bal;
END $$;
REVOKE ALL ON FUNCTION public.service_approve_coin_proof(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.service_approve_coin_proof(uuid) TO service_role;