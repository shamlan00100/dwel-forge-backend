
CREATE TABLE public.capex_scanned_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  capex_project_id uuid NOT NULL,
  path text NOT NULL,
  scanned_by uuid,
  scanned_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (capex_project_id, path)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.capex_scanned_documents TO authenticated;
GRANT ALL ON public.capex_scanned_documents TO service_role;

ALTER TABLE public.capex_scanned_documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY csd_pm_all ON public.capex_scanned_documents
  FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'building_manager'::app_role)
    AND capex_project_id IN (
      SELECT cp.id FROM public.capex_projects cp
      JOIN public.buildings b ON b.id = cp.building_id
      WHERE b.pm_id = public.current_pm_id()
    )
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'building_manager'::app_role)
    AND capex_project_id IN (
      SELECT cp.id FROM public.capex_projects cp
      JOIN public.buildings b ON b.id = cp.building_id
      WHERE b.pm_id = public.current_pm_id()
    )
  );

CREATE POLICY csd_landlord_select ON public.capex_scanned_documents
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.capex_projects cp
      JOIN public.properties p ON p.building_id = cp.building_id
      WHERE cp.id = capex_scanned_documents.capex_project_id
        AND p.landlord_id = auth.uid()
    )
  );

CREATE POLICY csd_super_admin_all ON public.capex_scanned_documents
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'::app_role));
