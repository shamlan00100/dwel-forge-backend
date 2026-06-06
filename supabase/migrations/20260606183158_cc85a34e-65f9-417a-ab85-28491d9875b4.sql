CREATE TABLE public.capex_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  capex_project_id uuid NOT NULL REFERENCES public.capex_projects(id) ON DELETE CASCADE,
  path text NOT NULL,
  label text,
  kind text NOT NULL DEFAULT 'document',
  uploaded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX capex_attachments_project_idx ON public.capex_attachments(capex_project_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.capex_attachments TO authenticated;
GRANT ALL ON public.capex_attachments TO service_role;

ALTER TABLE public.capex_attachments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "PMs and admins manage capex attachments"
ON public.capex_attachments
FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'building_manager') OR public.has_role(auth.uid(), 'super_admin'))
WITH CHECK (public.has_role(auth.uid(), 'building_manager') OR public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "Landlords view attachments for owned buildings"
ON public.capex_attachments
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.capex_projects cp
    JOIN public.properties p ON p.building_id = cp.building_id
    WHERE cp.id = capex_attachments.capex_project_id
      AND p.landlord_id = auth.uid()
  )
);