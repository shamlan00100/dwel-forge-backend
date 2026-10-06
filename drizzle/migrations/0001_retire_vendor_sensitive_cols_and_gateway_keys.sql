DROP FUNCTION IF EXISTS public.gen_vendor_invite_code();
ALTER TABLE public.vendors ALTER COLUMN commission_rate SET DEFAULT 0;
-- Values now live in vendor_private; blank the retired copies.
UPDATE public.vendors SET payout_iban = NULL, custom_commission_rate = NULL, merchant_id = NULL, invite_code = NULL, agreement_path = NULL, commission_rate = 0;
COMMENT ON COLUMN public.pm_companies.gateway_keys IS 'DEPRECATED: never store gateway secrets here; use project secrets and gateway_provider';
REVOKE SELECT, UPDATE, INSERT ON public.pm_companies FROM anon, authenticated;
GRANT SELECT (id, name, cr_number, contact_email, gateway_provider, created_at, updated_at) ON public.pm_companies TO authenticated;
GRANT INSERT (name, cr_number, contact_email, gateway_provider) ON public.pm_companies TO authenticated;
GRANT UPDATE (name, cr_number, contact_email, gateway_provider, updated_at) ON public.pm_companies TO authenticated;
UPDATE public.pm_companies SET gateway_keys = '{}'::jsonb WHERE gateway_keys <> '{}'::jsonb;