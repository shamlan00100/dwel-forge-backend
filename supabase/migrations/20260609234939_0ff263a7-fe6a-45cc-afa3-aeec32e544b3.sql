DROP POLICY IF EXISTS tickets_vendor_marketplace_select ON public.maintenance_tickets;

CREATE POLICY tickets_vendor_marketplace_select
ON public.maintenance_tickets
FOR SELECT
TO authenticated
USING (
  approval_status = 'approved'
  AND selected_quote_id IS NULL
  AND status = 'reported'
  AND scope = 'unit'
  AND EXISTS (
    SELECT 1 FROM public.vendors v
    WHERE v.profile_id = auth.uid()
  )
);