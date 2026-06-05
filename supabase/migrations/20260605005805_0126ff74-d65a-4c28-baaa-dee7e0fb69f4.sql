
-- 1) agm_meetings
CREATE TABLE public.agm_meetings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  building_id uuid NOT NULL REFERENCES public.buildings(id) ON DELETE CASCADE,
  title text NOT NULL,
  scheduled_at timestamptz NOT NULL,
  location text,
  agenda jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','completed','cancelled')),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_agm_meetings_building ON public.agm_meetings(building_id, scheduled_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.agm_meetings TO authenticated;
GRANT ALL ON public.agm_meetings TO service_role;
ALTER TABLE public.agm_meetings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "agm_meetings_pm_all" ON public.agm_meetings
  TO authenticated
  USING (has_role(auth.uid(),'building_manager') AND building_id IN (SELECT id FROM public.buildings WHERE pm_id = current_pm_id()))
  WITH CHECK (has_role(auth.uid(),'building_manager') AND building_id IN (SELECT id FROM public.buildings WHERE pm_id = current_pm_id()));

CREATE POLICY "agm_meetings_super_admin_all" ON public.agm_meetings
  TO authenticated
  USING (has_role(auth.uid(),'super_admin'))
  WITH CHECK (has_role(auth.uid(),'super_admin'));

CREATE POLICY "agm_meetings_landlord_select" ON public.agm_meetings FOR SELECT
  TO authenticated
  USING (EXISTS (SELECT 1 FROM public.properties p WHERE p.building_id = agm_meetings.building_id AND p.landlord_id = auth.uid()));

CREATE POLICY "agm_meetings_board_select" ON public.agm_meetings FOR SELECT
  TO authenticated
  USING (EXISTS (SELECT 1 FROM public.oa_board_members m WHERE m.building_id = agm_meetings.building_id AND m.profile_id = auth.uid()));

CREATE TRIGGER agm_meetings_touch BEFORE UPDATE ON public.agm_meetings
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- 2) agm_rsvps
CREATE TABLE public.agm_rsvps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id uuid NOT NULL REFERENCES public.agm_meetings(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  response text NOT NULL CHECK (response IN ('accepted','declined','tentative')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (meeting_id, owner_id)
);
CREATE INDEX idx_agm_rsvps_meeting ON public.agm_rsvps(meeting_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.agm_rsvps TO authenticated;
GRANT ALL ON public.agm_rsvps TO service_role;
ALTER TABLE public.agm_rsvps ENABLE ROW LEVEL SECURITY;

CREATE POLICY "agm_rsvps_pm_all" ON public.agm_rsvps
  TO authenticated
  USING (has_role(auth.uid(),'building_manager') AND meeting_id IN (SELECT id FROM public.agm_meetings WHERE building_id IN (SELECT id FROM public.buildings WHERE pm_id = current_pm_id())))
  WITH CHECK (has_role(auth.uid(),'building_manager') AND meeting_id IN (SELECT id FROM public.agm_meetings WHERE building_id IN (SELECT id FROM public.buildings WHERE pm_id = current_pm_id())));

CREATE POLICY "agm_rsvps_super_admin_all" ON public.agm_rsvps
  TO authenticated
  USING (has_role(auth.uid(),'super_admin'))
  WITH CHECK (has_role(auth.uid(),'super_admin'));

CREATE POLICY "agm_rsvps_owner_select" ON public.agm_rsvps FOR SELECT
  TO authenticated USING (owner_id = auth.uid());

CREATE POLICY "agm_rsvps_owner_insert" ON public.agm_rsvps FOR INSERT
  TO authenticated WITH CHECK (
    owner_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.agm_meetings m
      JOIN public.properties p ON p.building_id = m.building_id
      WHERE m.id = agm_rsvps.meeting_id AND p.landlord_id = auth.uid()
    )
  );

CREATE POLICY "agm_rsvps_owner_update" ON public.agm_rsvps FOR UPDATE
  TO authenticated USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());

CREATE POLICY "agm_rsvps_board_select" ON public.agm_rsvps FOR SELECT
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.agm_meetings m
    JOIN public.oa_board_members bm ON bm.building_id = m.building_id
    WHERE m.id = agm_rsvps.meeting_id AND bm.profile_id = auth.uid()
  ));

CREATE TRIGGER agm_rsvps_touch BEFORE UPDATE ON public.agm_rsvps
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- 3) capex_projects
CREATE TABLE public.capex_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  building_id uuid NOT NULL REFERENCES public.buildings(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  estimated_cost numeric(10,3) NOT NULL DEFAULT 0 CHECK (estimated_cost >= 0),
  actual_cost numeric(10,3) CHECK (actual_cost IS NULL OR actual_cost >= 0),
  status text NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed','approved','in_progress','completed','cancelled')),
  start_date date,
  end_date date,
  contractor_name text,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_capex_building ON public.capex_projects(building_id, status);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.capex_projects TO authenticated;
GRANT ALL ON public.capex_projects TO service_role;
ALTER TABLE public.capex_projects ENABLE ROW LEVEL SECURITY;

CREATE POLICY "capex_pm_all" ON public.capex_projects
  TO authenticated
  USING (has_role(auth.uid(),'building_manager') AND building_id IN (SELECT id FROM public.buildings WHERE pm_id = current_pm_id()))
  WITH CHECK (has_role(auth.uid(),'building_manager') AND building_id IN (SELECT id FROM public.buildings WHERE pm_id = current_pm_id()));

CREATE POLICY "capex_super_admin_all" ON public.capex_projects
  TO authenticated
  USING (has_role(auth.uid(),'super_admin'))
  WITH CHECK (has_role(auth.uid(),'super_admin'));

CREATE POLICY "capex_landlord_select" ON public.capex_projects FOR SELECT
  TO authenticated
  USING (EXISTS (SELECT 1 FROM public.properties p WHERE p.building_id = capex_projects.building_id AND p.landlord_id = auth.uid()));

CREATE POLICY "capex_board_select" ON public.capex_projects FOR SELECT
  TO authenticated
  USING (EXISTS (SELECT 1 FROM public.oa_board_members bm WHERE bm.building_id = capex_projects.building_id AND bm.profile_id = auth.uid()));

CREATE TRIGGER capex_projects_touch BEFORE UPDATE ON public.capex_projects
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- 4) Link existing proxies to meetings (optional)
ALTER TABLE public.agm_proxies
  ADD COLUMN agm_meeting_id uuid REFERENCES public.agm_meetings(id) ON DELETE SET NULL;
CREATE INDEX idx_agm_proxies_meeting ON public.agm_proxies(agm_meeting_id);
