CREATE OR REPLACE FUNCTION public.service_reserve_unique_amount(_ref text, _provider text, _base integer, _fallback boolean DEFAULT false)
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE n integer; cand integer; existing integer;
BEGIN
  SELECT unique_amount INTO existing FROM payment_unique_amounts WHERE order_ref = _ref AND provider = _provider;
  IF existing IS NOT NULL THEN RETURN existing; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('pay_unique:' || _provider));
  -- Harga asli dipakai lebih dulu; hanya bila pembeli lain sedang menunggu nominal yang sama, tambah Rp1, Rp2, ...
  FOR n IN SELECT g FROM generate_series(0, 299) g ORDER BY g LOOP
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
END $function$;
-- Lepaskan nominal lama yang belum dibayar agar pembeli berikutnya langsung mendapat harga asli.
UPDATE public.payment_unique_amounts SET expires_at = now() - interval '1 hour' WHERE paid_at IS NULL AND provider IN ('paynotif','gobiz') AND expires_at < now();