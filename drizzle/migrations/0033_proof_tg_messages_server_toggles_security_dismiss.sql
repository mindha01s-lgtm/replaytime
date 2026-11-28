ALTER TABLE public.membership_payment_proofs ADD COLUMN IF NOT EXISTS telegram_messages jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.active_shows ADD COLUMN IF NOT EXISTS server2_enabled boolean NOT NULL DEFAULT true;
ALTER TABLE public.active_shows ADD COLUMN IF NOT EXISTS server3_enabled boolean NOT NULL DEFAULT true;
ALTER TABLE public.viewer_security ADD COLUMN IF NOT EXISTS dismissed_at timestamptz;
ALTER TABLE public.viewer_capture_requests ADD COLUMN IF NOT EXISTS dismissed_at timestamptz;

CREATE OR REPLACE FUNCTION public.service_record_viewer_strike(_browser text, _show uuid, _user uuid, _token uuid, _token_kind text, _access text, _phone text, _email text, _name text, _kind text, _event uuid)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE r public.viewer_security; added integer;
BEGIN
 IF _kind NOT IN ('right_click','inspect_shortcut','screenshot_shortcut') THEN RAISE EXCEPTION 'invalid kind'; END IF;
 INSERT INTO public.viewer_security(browser_id,user_id,show_id,token_id,token_kind,access_token,phone,email,name) VALUES (_browser,_user,_show,_token,_token_kind,_access,_phone,_email,_name) ON CONFLICT (browser_id) DO NOTHING;
 SELECT * INTO r FROM public.viewer_security WHERE browser_id=_browser FOR UPDATE;
 IF NOT r.blocked AND (r.last_event_id IS NULL OR r.last_at < now()-interval '3 seconds') THEN
 INSERT INTO public.viewer_security_events(id,browser_id,show_id,kind) VALUES (_event,_browser,_show,_kind) ON CONFLICT(id) DO NOTHING;
 GET DIAGNOSTICS added = ROW_COUNT;
 IF added>0 THEN
 UPDATE public.viewer_security SET strike_count=LEAST(strike_count+1,3),blocked=(strike_count+1>=3),last_type=_kind,last_at=now(),last_event_id=_event,user_id=COALESCE(_user,user_id),show_id=_show,token_id=_token,token_kind=_token_kind,access_token=_access,phone=_phone,email=_email,name=_name,dismissed_at=NULL WHERE browser_id=_browser RETURNING * INTO r;
 END IF;
 END IF;
 RETURN jsonb_build_object('count',r.strike_count,'blocked',r.blocked,'kind',r.last_type);
END $function$;

CREATE OR REPLACE FUNCTION public.admin_list_capture_requests(_show uuid DEFAULT NULL::uuid)
 RETURNS TABLE(id uuid, browser_id text, show_id uuid, show_title text, token_kind text, access_token text, phone text, email text, name text, kinds text[], reason text, status text, created_at timestamp with time zone, decided_at timestamp with time zone)
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN QUERY SELECT r.id, r.browser_id, r.show_id, s.title, r.token_kind, r.access_token, r.phone, r.email, r.name, r.kinds, r.reason, r.status, r.created_at, r.decided_at
  FROM public.viewer_capture_requests r LEFT JOIN public.active_shows s ON s.id = r.show_id
  WHERE r.dismissed_at IS NULL AND (_show IS NULL OR r.show_id = _show)
  ORDER BY (r.status = 'pending') DESC, r.created_at DESC LIMIT 100;
END $function$;

-- Admin menyembunyikan catatan pelanggaran (satu perangkat atau semua bila _browser NULL).
CREATE OR REPLACE FUNCTION public.admin_dismiss_viewer_security(_browser text DEFAULT NULL)
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE n integer;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  UPDATE public.viewer_security SET dismissed_at = now(), strike_count = CASE WHEN blocked THEN strike_count ELSE 0 END
  WHERE dismissed_at IS NULL AND (_browser IS NULL OR browser_id = _browser);
  GET DIAGNOSTICS n = ROW_COUNT; RETURN n;
END $function$;

CREATE OR REPLACE FUNCTION public.admin_dismiss_capture_requests(_id uuid DEFAULT NULL)
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE n integer;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  UPDATE public.viewer_capture_requests SET dismissed_at = now()
  WHERE dismissed_at IS NULL AND (_id IS NULL OR id = _id);
  GET DIAGNOSTICS n = ROW_COUNT; RETURN n;
END $function$;

REVOKE ALL ON FUNCTION public.admin_dismiss_viewer_security(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_dismiss_capture_requests(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_dismiss_viewer_security(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_dismiss_capture_requests(uuid) TO authenticated;

-- Show berakhir (live dimatikan, show dinonaktifkan, atau dipindah ke replay):
-- sembunyikan catatan show itu. Perangkat yang diblokir tetap tampil agar admin bisa membuka blokir.
CREATE OR REPLACE FUNCTION public.dismiss_security_on_show_end()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF (OLD.is_live AND NOT NEW.is_live)
     OR (OLD.is_active AND NOT NEW.is_active)
     OR (OLD.replay_id IS NULL AND NEW.replay_id IS NOT NULL) THEN
    UPDATE public.viewer_security SET dismissed_at = now(), strike_count = 0
      WHERE show_id = NEW.id AND dismissed_at IS NULL AND NOT blocked;
    UPDATE public.viewer_capture_requests SET dismissed_at = now()
      WHERE show_id = NEW.id AND dismissed_at IS NULL;
  END IF;
  RETURN NEW;
END $function$;

DROP TRIGGER IF EXISTS trg_dismiss_security_on_show_end ON public.active_shows;
CREATE TRIGGER trg_dismiss_security_on_show_end AFTER UPDATE OF is_live, is_active, replay_id ON public.active_shows
FOR EACH ROW EXECUTE FUNCTION public.dismiss_security_on_show_end();