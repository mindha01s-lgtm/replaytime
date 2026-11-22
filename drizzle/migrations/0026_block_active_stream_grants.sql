CREATE OR REPLACE FUNCTION public.service_stream_blocked(_browser text, _token_id uuid DEFAULT NULL) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
SELECT public.service_buyer_blocked(NULL,'','',_browser)
 OR EXISTS (SELECT 1 FROM public.membership_tokens m WHERE m.id=_token_id AND public.service_buyer_blocked(NULL,m.phone))
 OR EXISTS (SELECT 1 FROM public.orders o WHERE o.access_token IN (SELECT token FROM public.active_show_tokens WHERE id=_token_id UNION ALL SELECT token FROM public.replay_personal_tokens WHERE id=_token_id) AND public.service_buyer_blocked(o.user_id,o.user_phone))
 OR EXISTS (SELECT 1 FROM public.viewer_security v WHERE v.token_id=_token_id AND v.blocked AND v.blocked_by IS NOT NULL AND coalesce((SELECT max_devices FROM public.active_show_tokens WHERE id=_token_id),(SELECT max_devices FROM public.membership_tokens WHERE id=_token_id),2)=1)
$$;
REVOKE ALL ON FUNCTION public.service_stream_blocked(text,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.service_stream_blocked(text,uuid) TO service_role;