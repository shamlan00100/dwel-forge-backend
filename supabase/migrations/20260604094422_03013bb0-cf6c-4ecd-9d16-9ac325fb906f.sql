
DROP POLICY IF EXISTS "order_photos_tenant_insert" ON storage.objects;
DROP POLICY IF EXISTS "order_photos_tenant_read" ON storage.objects;
DROP POLICY IF EXISTS "order_photos_vendor_read" ON storage.objects;

CREATE POLICY "order_photos_tenant_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'dwel-vault'
    AND (storage.foldername(name))[1] = 'order-photos'
    AND (storage.foldername(name))[2] = auth.uid()::text
  );

CREATE POLICY "order_photos_tenant_read" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'dwel-vault'
    AND (storage.foldername(name))[1] = 'order-photos'
    AND (storage.foldername(name))[2] = auth.uid()::text
  );

CREATE POLICY "order_photos_vendor_read" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'dwel-vault'
    AND (storage.foldername(name))[1] = 'order-photos'
    AND EXISTS (
      SELECT 1 FROM public.marketplace_orders mo
      JOIN public.vendors v ON v.id = mo.vendor_id
      WHERE v.profile_id = auth.uid()
        AND mo.photo_path = storage.objects.name
    )
  );
