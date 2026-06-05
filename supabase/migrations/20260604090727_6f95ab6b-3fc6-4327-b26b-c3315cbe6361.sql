
ALTER TYPE public.order_status ADD VALUE IF NOT EXISTS 'approved';
ALTER TYPE public.order_status ADD VALUE IF NOT EXISTS 'rejected';

ALTER TABLE public.marketplace_orders
  ADD COLUMN IF NOT EXISTS scheduled_at timestamptz,
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS photo_path text;

DROP POLICY IF EXISTS "orders_vendor_update" ON public.marketplace_orders;
CREATE POLICY "orders_vendor_update" ON public.marketplace_orders
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = marketplace_orders.vendor_id AND v.profile_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = marketplace_orders.vendor_id AND v.profile_id = auth.uid()));

DROP POLICY IF EXISTS "dwel-vault: order photos readable by parties" ON storage.objects;
CREATE POLICY "dwel-vault: order photos readable by parties" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'dwel-vault'
    AND (storage.foldername(name))[1] = 'order-photos'
    AND EXISTS (
      SELECT 1 FROM public.marketplace_orders o
      LEFT JOIN public.vendors v ON v.id = o.vendor_id
      WHERE o.photo_path = name
        AND (o.tenant_id = auth.uid() OR v.profile_id = auth.uid())
    )
  );
