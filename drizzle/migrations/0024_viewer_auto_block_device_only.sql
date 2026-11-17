CREATE OR REPLACE FUNCTION public.viewer_security_auto_block_marker()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  -- Automatic (service) blocks are device-only: clear the admin marker so account/token stay unblocked.
  IF NEW.blocked AND NOT COALESCE(OLD.blocked, false) AND auth.uid() IS NULL THEN NEW.blocked_by := NULL; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER viewer_security_auto_block_marker BEFORE UPDATE ON public.viewer_security FOR EACH ROW EXECUTE FUNCTION public.viewer_security_auto_block_marker();