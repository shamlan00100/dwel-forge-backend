
-- Board member documents
CREATE TABLE public.oa_board_member_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  board_member_id uuid NOT NULL REFERENCES public.oa_board_members(id) ON DELETE CASCADE,
  building_id uuid NOT NULL,
  doc_type text NOT NULL,
  file_name text NOT NULL,
  file_path text NOT NULL,
  uploaded_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.oa_board_member_documents TO authenticated;
GRANT ALL ON public.oa_board_member_documents TO service_role;
ALTER TABLE public.oa_board_member_documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY oa_bm_docs_pm_all ON public.oa_board_member_documents FOR ALL TO authenticated
USING (has_role(auth.uid(),'building_manager') AND building_id IN (SELECT id FROM public.buildings WHERE pm_id = current_pm_id()))
WITH CHECK (has_role(auth.uid(),'building_manager') AND building_id IN (SELECT id FROM public.buildings WHERE pm_id = current_pm_id()));

CREATE POLICY oa_bm_docs_owner_select ON public.oa_board_member_documents FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.properties p WHERE p.building_id = oa_board_member_documents.building_id AND p.landlord_id = auth.uid()));

CREATE POLICY oa_bm_docs_board_select ON public.oa_board_member_documents FOR SELECT TO authenticated
USING (is_board_member_of_building(building_id));

CREATE POLICY oa_bm_docs_admin_all ON public.oa_board_member_documents FOR ALL TO authenticated
USING (has_role(auth.uid(),'super_admin')) WITH CHECK (has_role(auth.uid(),'super_admin'));

-- Capex documents
CREATE TABLE public.capex_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  capex_project_id uuid NOT NULL REFERENCES public.capex_projects(id) ON DELETE CASCADE,
  doc_type text NOT NULL,
  file_name text NOT NULL,
  file_path text NOT NULL,
  uploaded_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.capex_documents TO authenticated;
GRANT ALL ON public.capex_documents TO service_role;
ALTER TABLE public.capex_documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY capex_docs_pm_all ON public.capex_documents FOR ALL TO authenticated
USING (has_role(auth.uid(),'building_manager') AND capex_project_id IN (
  SELECT cp.id FROM public.capex_projects cp JOIN public.buildings b ON b.id = cp.building_id WHERE b.pm_id = current_pm_id()))
WITH CHECK (has_role(auth.uid(),'building_manager') AND capex_project_id IN (
  SELECT cp.id FROM public.capex_projects cp JOIN public.buildings b ON b.id = cp.building_id WHERE b.pm_id = current_pm_id()));

CREATE POLICY capex_docs_owner_select ON public.capex_documents FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.capex_projects cp JOIN public.properties p ON p.building_id = cp.building_id
  WHERE cp.id = capex_documents.capex_project_id AND p.landlord_id = auth.uid()));

CREATE POLICY capex_docs_board_select ON public.capex_documents FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.capex_projects cp WHERE cp.id = capex_documents.capex_project_id AND is_board_member_of_building(cp.building_id)));

CREATE POLICY capex_docs_admin_all ON public.capex_documents FOR ALL TO authenticated
USING (has_role(auth.uid(),'super_admin')) WITH CHECK (has_role(auth.uid(),'super_admin'));

-- Storage: allow owners and board members in the same building to read board/capex documents in dwel-vault
CREATE POLICY "dwel-vault: board member docs readable by stakeholders" ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'dwel-vault' AND EXISTS (
    SELECT 1 FROM public.oa_board_member_documents d
    WHERE d.file_path = storage.objects.name
      AND (
        (EXISTS (SELECT 1 FROM public.properties p WHERE p.building_id = d.building_id AND p.landlord_id = auth.uid()))
        OR is_board_member_of_building(d.building_id)
      )
  )
);

CREATE POLICY "dwel-vault: capex docs readable by stakeholders" ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'dwel-vault' AND EXISTS (
    SELECT 1 FROM public.capex_documents d
    JOIN public.capex_projects cp ON cp.id = d.capex_project_id
    WHERE d.file_path = storage.objects.name
      AND (
        (EXISTS (SELECT 1 FROM public.properties p WHERE p.building_id = cp.building_id AND p.landlord_id = auth.uid()))
        OR is_board_member_of_building(cp.building_id)
      )
  )
);
