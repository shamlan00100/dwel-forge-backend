
-- Storage RLS policies for dwel-vault bucket
-- Paths: receipts/<uid>/<file>, documents/<uid>/<file>

CREATE POLICY "dwel-vault: auth can upload receipts/documents"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'dwel-vault'
  AND (storage.foldername(name))[1] IN ('receipts','documents')
  AND (storage.foldername(name))[2] = auth.uid()::text
);

CREATE POLICY "dwel-vault: auth can read own files"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'dwel-vault'
  AND (
    owner = auth.uid()
    OR public.has_role(auth.uid(),'building_manager')
    OR public.has_role(auth.uid(),'super_admin')
  )
);

CREATE POLICY "dwel-vault: managers can update"
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'dwel-vault'
  AND (public.has_role(auth.uid(),'building_manager') OR public.has_role(auth.uid(),'super_admin'))
);

CREATE POLICY "dwel-vault: managers can delete"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'dwel-vault'
  AND (public.has_role(auth.uid(),'building_manager') OR public.has_role(auth.uid(),'super_admin'))
);
