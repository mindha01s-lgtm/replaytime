CREATE OR REPLACE FUNCTION public.service_buyer_blocked(_user_id uuid DEFAULT NULL, _phone text DEFAULT '', _email text DEFAULT '', _browser text DEFAULT '') RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
WITH identity AS (
 SELECT _user_id uid, public.norm_phone(_phone) phone, lower(trim(coalesce(_email,''))) email
 UNION SELECT p.user_id, public.norm_phone(p.phone), lower(trim(p.email)) FROM public.profiles p WHERE p.user_id=_user_id
 UNION SELECT o.user_id, public.norm_phone(o.user_phone), '' FROM public.orders o WHERE _user_id IS NOT NULL AND o.user_id=_user_id
 UNION SELECT o.user_id, public.norm_phone(o.phone), lower(trim(o.email)) FROM public.membership_orders o WHERE _user_id IS NOT NULL AND o.user_id=_user_id
)
SELECT EXISTS (SELECT 1 FROM public.blocked_users b, identity i WHERE b.active AND ((i.uid IS NOT NULL AND b.user_id=i.uid) OR (i.phone<>'' AND public.norm_phone(b.phone)=i.phone) OR (i.email<>'' AND lower(trim(b.email))=i.email)))
 OR EXISTS (SELECT 1 FROM public.viewer_security v, identity i WHERE v.blocked AND v.blocked_by IS NOT NULL AND ((i.uid IS NOT NULL AND v.user_id=i.uid) OR (i.phone<>'' AND public.norm_phone(v.phone)=i.phone) OR (i.email<>'' AND lower(trim(v.email))=i.email)))
 OR EXISTS (SELECT 1 FROM public.blocked_browsers b WHERE _browser<>'' AND b.browser_id=_browser AND NOT b.unblocked)
 OR EXISTS (SELECT 1 FROM public.viewer_security v WHERE _browser<>'' AND v.browser_id=_browser AND v.blocked)
$$;
REVOKE ALL ON FUNCTION public.service_buyer_blocked(uuid,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.service_buyer_blocked(uuid,text,text,text) TO service_role;
CREATE OR REPLACE FUNCTION public.am_i_blocked() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT auth.uid() IS NOT NULL AND public.service_buyer_blocked(auth.uid()); $$;
GRANT EXECUTE ON FUNCTION public.am_i_blocked() TO authenticated;
CREATE OR REPLACE FUNCTION public.guard_blocked_purchase() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF TG_TABLE_NAME='orders' THEN
  IF public.service_buyer_blocked(NEW.user_id, NEW.user_phone) THEN RAISE EXCEPTION 'buyer_blocked' USING ERRCODE='42501'; END IF;
 ELSIF TG_TABLE_NAME='membership_orders' THEN
  IF public.service_buyer_blocked(NEW.user_id, NEW.phone, NEW.email) THEN RAISE EXCEPTION 'buyer_blocked' USING ERRCODE='42501'; END IF;
 ELSIF TG_TABLE_NAME='coin_balances' AND NEW.balance<OLD.balance THEN
  IF public.service_buyer_blocked(NEW.user_id) THEN RAISE EXCEPTION 'buyer_blocked' USING ERRCODE='42501'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_blocked_purchase() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER guard_blocked_order BEFORE INSERT ON public.orders FOR EACH ROW EXECUTE FUNCTION public.guard_blocked_purchase();
CREATE TRIGGER guard_blocked_membership_order BEFORE INSERT ON public.membership_orders FOR EACH ROW EXECUTE FUNCTION public.guard_blocked_purchase();
CREATE TRIGGER guard_blocked_coin_spend BEFORE UPDATE OF balance ON public.coin_balances FOR EACH ROW EXECUTE FUNCTION public.guard_blocked_purchase();