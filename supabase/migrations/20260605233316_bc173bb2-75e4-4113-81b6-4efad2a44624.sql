
CREATE POLICY "receipts_landlord_update"
ON public.receipt_uploads
FOR UPDATE
TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.invoices i
  JOIN public.leases l ON l.id = i.lease_id
  JOIN public.properties p ON p.id = l.property_id
  WHERE i.id = receipt_uploads.invoice_id AND p.landlord_id = auth.uid()
))
WITH CHECK (EXISTS (
  SELECT 1 FROM public.invoices i
  JOIN public.leases l ON l.id = i.lease_id
  JOIN public.properties p ON p.id = l.property_id
  WHERE i.id = receipt_uploads.invoice_id AND p.landlord_id = auth.uid()
));

CREATE POLICY "invoices_landlord_update"
ON public.invoices
FOR UPDATE
TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.leases l
  JOIN public.properties p ON p.id = l.property_id
  WHERE l.id = invoices.lease_id AND p.landlord_id = auth.uid()
))
WITH CHECK (EXISTS (
  SELECT 1 FROM public.leases l
  JOIN public.properties p ON p.id = l.property_id
  WHERE l.id = invoices.lease_id AND p.landlord_id = auth.uid()
));
