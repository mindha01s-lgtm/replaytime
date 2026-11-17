CREATE INDEX IF NOT EXISTS idx_wa_outbox_created_at_desc ON public.wa_outbox (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wa_outbox_order_created_at_desc ON public.wa_outbox (related_order_id, created_at DESC);
COMMENT ON INDEX public.idx_wa_outbox_created_at_desc IS 'Supports bounded latest Fonnte failure/success checks without scanning all historical messages.';
COMMENT ON INDEX public.idx_wa_outbox_order_created_at_desc IS 'Supports latest retry and delivery checks for a single order without scanning all historical messages.';