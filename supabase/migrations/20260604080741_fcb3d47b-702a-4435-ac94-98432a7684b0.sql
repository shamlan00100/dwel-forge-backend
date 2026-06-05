
-- Buildings: add area + backfill
ALTER TABLE public.buildings ADD COLUMN IF NOT EXISTS area text;
UPDATE public.buildings SET address = 'Saar' WHERE address IS NULL OR btrim(address) = '' OR lower(address) = 'test';
UPDATE public.buildings SET area = 'Saar' WHERE area IS NULL OR btrim(area) = '';

-- Vendors: allow admin-created records w/o linked profile, add agreement + coverage
ALTER TABLE public.vendors ALTER COLUMN profile_id DROP NOT NULL;
ALTER TABLE public.vendors ADD COLUMN IF NOT EXISTS agreement_path text;
ALTER TABLE public.vendors ADD COLUMN IF NOT EXISTS coverage_scope text NOT NULL DEFAULT 'national'
  CHECK (coverage_scope IN ('national','areas'));
ALTER TABLE public.vendors ADD COLUMN IF NOT EXISTS coverage_areas text[] NOT NULL DEFAULT '{}';

-- Storage policies for vendor-agreements/ folder in dwel-vault (admin only)
DROP POLICY IF EXISTS "Admins upload vendor agreements" ON storage.objects;
CREATE POLICY "Admins upload vendor agreements" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'dwel-vault'
    AND (storage.foldername(name))[1] = 'vendor-agreements'
    AND public.has_role(auth.uid(), 'super_admin')
  );

DROP POLICY IF EXISTS "Admins read vendor agreements" ON storage.objects;
CREATE POLICY "Admins read vendor agreements" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'dwel-vault'
    AND (storage.foldername(name))[1] = 'vendor-agreements'
    AND public.has_role(auth.uid(), 'super_admin')
  );
