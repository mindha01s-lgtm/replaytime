CREATE TABLE public.viewer_security (
 browser_id text PRIMARY KEY, user_id uuid, show_id uuid, token_id uuid, token_kind text NOT NULL DEFAULT '', access_token text NOT NULL DEFAULT '', phone text NOT NULL DEFAULT '', email text NOT NULL DEFAULT '', name text NOT NULL DEFAULT '', strike_count integer NOT NULL DEFAULT 0, blocked boolean NOT NULL DEFAULT false, last_type text NOT NULL DEFAULT '', last_at timestamptz NOT NULL DEFAULT now(), last_event_id uuid, blocked_by uuid
);
GRANT SELECT ON public.viewer_security TO authenticated;
GRANT ALL ON public.viewer_security TO service_role;
ALTER TABLE public.viewer_security ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin_view_security" ON public.viewer_security FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE INDEX viewer_security_user ON public.viewer_security(user_id) WHERE blocked = true;
CREATE TABLE public.viewer_security_events (id uuid PRIMARY KEY, browser_id text NOT NULL, show_id uuid, kind text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.viewer_security_events TO authenticated;
GRANT ALL ON public.viewer_security_events TO service_role;
ALTER TABLE public.viewer_security_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin_view_security_events" ON public.viewer_security_events FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE OR REPLACE FUNCTION public.service_record_viewer_strike(_browser text, _show uuid, _user uuid, _token uuid, _token_kind text, _access text, _phone text, _email text, _name text, _kind text, _event uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.viewer_security; added integer;
BEGIN
 IF _kind NOT IN ('right_click','inspect_shortcut','screenshot_shortcut') THEN RAISE EXCEPTION 'invalid kind'; END IF;
 INSERT INTO public.viewer_security(browser_id,user_id,show_id,token_id,token_kind,access_token,phone,email,name) VALUES (_browser,_user,_show,_token,_token_kind,_access,_phone,_email,_name) ON CONFLICT (browser_id) DO NOTHING;
 SELECT * INTO r FROM public.viewer_security WHERE browser_id=_browser FOR UPDATE;
 IF NOT r.blocked AND (r.last_event_id IS NULL OR r.last_at < now()-interval '3 seconds') THEN
 INSERT INTO public.viewer_security_events(id,browser_id,show_id,kind) VALUES (_event,_browser,_show,_kind) ON CONFLICT(id) DO NOTHING;
 GET DIAGNOSTICS added = ROW_COUNT;
 IF added>0 THEN
 UPDATE public.viewer_security SET strike_count=LEAST(strike_count+1,3),blocked=(strike_count+1>=3),last_type=_kind,last_at=now(),last_event_id=_event,user_id=COALESCE(_user,user_id),show_id=_show,token_id=_token,token_kind=_token_kind,access_token=_access,phone=_phone,email=_email,name=_name WHERE browser_id=_browser RETURNING * INTO r;
 END IF;
 END IF;
 RETURN jsonb_build_object('count',r.strike_count,'blocked',r.blocked,'kind',r.last_type);
END $$;
REVOKE ALL ON FUNCTION public.service_record_viewer_strike(text,uuid,uuid,uuid,text,text,text,text,text,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.service_record_viewer_strike(text,uuid,uuid,uuid,text,text,text,text,text,text,uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.admin_viewer_security_action(_browser text,_action text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 IF _action NOT IN ('block','unblock','reset') THEN RAISE EXCEPTION 'invalid action'; END IF;
 UPDATE public.viewer_security SET blocked=(_action='block'),strike_count=CASE WHEN _action='reset' THEN 0 ELSE strike_count END,blocked_by=auth.uid() WHERE browser_id=_browser;
END $$;
REVOKE ALL ON FUNCTION public.admin_viewer_security_action(text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_viewer_security_action(text,text) TO authenticated,service_role;