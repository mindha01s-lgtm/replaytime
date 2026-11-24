CREATE TABLE public.payment_gateway_state (
  provider text PRIMARY KEY CHECK (provider IN ('gobiz','paynotif')),
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'unconfigured',
  last_ok_at timestamptz,
  last_error text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.payment_gateway_state TO service_role;
ALTER TABLE public.payment_gateway_state ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.payment_unique_amounts (
  order_ref text PRIMARY KEY,
  provider text NOT NULL,
  base_amount integer NOT NULL,
  unique_amount integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '15 minutes',
  paid_at timestamptz,
  matched_ref text,
  fallback_used boolean NOT NULL DEFAULT false
);
CREATE INDEX payment_unique_amounts_lookup ON public.payment_unique_amounts (provider, unique_amount, expires_at);
CREATE UNIQUE INDEX payment_unique_amounts_matched ON public.payment_unique_amounts (provider, matched_ref) WHERE matched_ref IS NOT NULL;
GRANT ALL ON public.payment_unique_amounts TO service_role;
ALTER TABLE public.payment_unique_amounts ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.service_reserve_unique_amount(_ref text, _provider text, _base integer, _fallback boolean DEFAULT false)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer; cand integer; existing integer;
BEGIN
  SELECT unique_amount INTO existing FROM payment_unique_amounts WHERE order_ref = _ref AND provider = _provider;
  IF existing IS NOT NULL THEN RETURN existing; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('pay_unique:' || _provider));
  FOR n IN SELECT g FROM generate_series(1, 299) g ORDER BY random() LOOP
    cand := _base + n;
    IF NOT EXISTS (SELECT 1 FROM payment_unique_amounts
                   WHERE provider = _provider AND unique_amount = cand
                     AND paid_at IS NULL AND expires_at > now() - interval '5 minutes') THEN
      INSERT INTO payment_unique_amounts(order_ref, provider, base_amount, unique_amount, fallback_used)
      VALUES (_ref, _provider, _base, cand, _fallback)
      ON CONFLICT (order_ref) DO UPDATE SET provider = EXCLUDED.provider, base_amount = EXCLUDED.base_amount,
        unique_amount = EXCLUDED.unique_amount, created_at = now(), expires_at = now() + interval '15 minutes',
        fallback_used = EXCLUDED.fallback_used, paid_at = NULL, matched_ref = NULL;
      RETURN cand;
    END IF;
  END LOOP;
  RAISE EXCEPTION 'no_unique_amount_available';
END $$;
REVOKE ALL ON FUNCTION public.service_reserve_unique_amount(text, text, integer, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.service_reserve_unique_amount(text, text, integer, boolean) TO service_role;

INSERT INTO public.site_settings(key, value) VALUES ('payment_primary','pakasir'), ('payment_backup','none')
ON CONFLICT (key) DO NOTHING;