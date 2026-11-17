CREATE TABLE public.viewer_capture_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  browser_id text NOT NULL,
  show_id uuid,
  user_id uuid,
  token_id uuid,
  token_kind text NOT NULL DEFAULT 'guest',
  access_token text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  name text NOT NULL DEFAULT '',
  kinds text[] NOT NULL DEFAULT '{}',
  reason text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','revoked')),
  decided_by uuid,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_capture_requests_browser_show ON public.viewer_capture_requests(browser_id, show_id, created_at DESC);
CREATE INDEX idx_capture_requests_created ON public.viewer_capture_requests(created_at DESC);
GRANT ALL ON public.viewer_capture_requests TO service_role;
ALTER TABLE public.viewer_capture_requests ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.admin_list_capture_requests(_show uuid DEFAULT NULL)
RETURNS TABLE(id uuid, browser_id text, show_id uuid, show_title text, token_kind text, access_token text, phone text, email text, name text, kinds text[], reason text, status text, created_at timestamptz, decided_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN QUERY SELECT r.id, r.browser_id, r.show_id, s.title, r.token_kind, r.access_token, r.phone, r.email, r.name, r.kinds, r.reason, r.status, r.created_at, r.decided_at
  FROM public.viewer_capture_requests r LEFT JOIN public.active_shows s ON s.id = r.show_id
  WHERE _show IS NULL OR r.show_id = _show
  ORDER BY (r.status = 'pending') DESC, r.created_at DESC LIMIT 100;
END $$;
REVOKE ALL ON FUNCTION public.admin_list_capture_requests(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_capture_requests(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_decide_capture_request(_id uuid, _status text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF _status NOT IN ('approved','rejected','revoked') THEN RAISE EXCEPTION 'invalid status'; END IF;
  UPDATE public.viewer_capture_requests SET status = _status, decided_by = auth.uid(), decided_at = now() WHERE id = _id;
END $$;
REVOKE ALL ON FUNCTION public.admin_decide_capture_request(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_decide_capture_request(uuid, text) TO authenticated;

-- WhatsApp nonaktif: jangan menulis riwayat kegagalan ke wa_outbox.
CREATE OR REPLACE FUNCTION public.wa_outbox_skip_when_disabled()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF COALESCE((SELECT value FROM public.site_settings WHERE key = 'wa_enabled'), 'false') <> 'true' THEN RETURN NULL; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER wa_outbox_skip_when_disabled BEFORE INSERT ON public.wa_outbox FOR EACH ROW EXECUTE FUNCTION public.wa_outbox_skip_when_disabled();