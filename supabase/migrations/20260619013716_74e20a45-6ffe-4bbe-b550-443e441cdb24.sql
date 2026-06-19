
-- Re-grant commission rate columns (needed by marketplace pricing); keep IBAN/merchant locked
GRANT SELECT (commission_rate, custom_commission_rate) ON public.vendors TO authenticated;
-- payout_iban and merchant_id remain revoked from authenticated.
