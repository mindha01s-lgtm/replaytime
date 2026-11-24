ALTER TABLE public.payment_gateway_state DROP CONSTRAINT payment_gateway_state_provider_check;
ALTER TABLE public.payment_gateway_state ADD CONSTRAINT payment_gateway_state_provider_check CHECK (provider IN ('wijayapay', 'gobiz', 'paynotif'));
ALTER TABLE public.payment_unique_amounts ADD COLUMN IF NOT EXISTS qr_string text;
COMMENT ON COLUMN public.payment_unique_amounts.qr_string IS 'Server-only issued QR cache; never recreate invoices during verification.';
COMMENT ON TABLE public.payment_gateway_state IS 'Private gateway health. Legacy notification gateway states retired; new runtime uses WijayaPay only.';