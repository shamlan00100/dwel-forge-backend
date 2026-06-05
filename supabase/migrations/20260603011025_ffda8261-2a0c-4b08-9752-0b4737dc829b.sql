
-- =========================================================================
-- 1) buildings: add unique RERA Owners Association number
-- =========================================================================
ALTER TABLE public.buildings
  ADD COLUMN rera_oa_number text UNIQUE;

-- =========================================================================
-- 2) maintenance_tickets
-- =========================================================================
CREATE TABLE public.maintenance_tickets (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id         uuid NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  tenant_id           uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  title               text NOT NULL,
  description         text NOT NULL,
  urgency             text NOT NULL DEFAULT 'medium'
                        CHECK (urgency IN ('low','medium','high','emergency')),
  status              text NOT NULL DEFAULT 'reported'
                        CHECK (status IN ('reported','assigned','in_progress','resolved','closed')),
  assigned_vendor_id  uuid REFERENCES public.vendors(id) ON DELETE SET NULL,
  estimated_cost      numeric(10,3) CHECK (estimated_cost IS NULL OR estimated_cost >= 0),
  actual_cost         numeric(10,3) CHECK (actual_cost    IS NULL OR actual_cost    >= 0),
  photo_url           text,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_tickets_property ON public.maintenance_tickets(property_id);
CREATE INDEX idx_tickets_tenant   ON public.maintenance_tickets(tenant_id);
CREATE INDEX idx_tickets_vendor   ON public.maintenance_tickets(assigned_vendor_id);
CREATE INDEX idx_tickets_status   ON public.maintenance_tickets(status);

CREATE TRIGGER trg_tickets_updated BEFORE UPDATE ON public.maintenance_tickets
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- =========================================================================
-- 3) oa_board_members
-- =========================================================================
CREATE TABLE public.oa_board_members (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  building_id         uuid NOT NULL REFERENCES public.buildings(id) ON DELETE CASCADE,
  profile_id          uuid NOT NULL REFERENCES public.profiles(id)  ON DELETE CASCADE,
  role                text NOT NULL
                        CHECK (role IN ('chairman','vice_chairman','treasurer','secretary','board_member')),
  good_conduct_status boolean NOT NULL DEFAULT false,
  is_resident         boolean NOT NULL DEFAULT true,
  created_at          timestamptz NOT NULL DEFAULT now(),
  UNIQUE (building_id, profile_id)
);

CREATE INDEX idx_oa_board_building ON public.oa_board_members(building_id);
CREATE INDEX idx_oa_board_profile  ON public.oa_board_members(profile_id);

-- =========================================================================
-- 4) GRANTS (PostgREST/Data API)
-- =========================================================================
GRANT SELECT, INSERT, UPDATE, DELETE ON public.maintenance_tickets TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.oa_board_members    TO authenticated;
GRANT ALL ON public.maintenance_tickets, public.oa_board_members   TO service_role;

-- =========================================================================
-- 5) ENABLE RLS
-- =========================================================================
ALTER TABLE public.maintenance_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.oa_board_members    ENABLE ROW LEVEL SECURITY;

-- =========================================================================
-- 6) POLICIES — maintenance_tickets
-- =========================================================================

-- Tenant: read tickets on properties they currently lease OR tickets they reported
CREATE POLICY tickets_tenant_select ON public.maintenance_tickets
  FOR SELECT TO authenticated
  USING (
    tenant_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.leases l
      WHERE l.property_id = maintenance_tickets.property_id
        AND l.tenant_id   = auth.uid()
    )
  );

-- Tenant: create a ticket on a property they currently lease, as themselves, status reported
CREATE POLICY tickets_tenant_insert ON public.maintenance_tickets
  FOR INSERT TO authenticated
  WITH CHECK (
    tenant_id = auth.uid()
    AND status = 'reported'
    AND assigned_vendor_id IS NULL
    AND EXISTS (
      SELECT 1 FROM public.leases l
      WHERE l.property_id = maintenance_tickets.property_id
        AND l.tenant_id   = auth.uid()
    )
  );

-- Tenant: edit their own ticket only while still 'reported'
CREATE POLICY tickets_tenant_update ON public.maintenance_tickets
  FOR UPDATE TO authenticated
  USING  (tenant_id = auth.uid() AND status = 'reported')
  WITH CHECK (tenant_id = auth.uid());

-- Landlord: read tickets on their properties
CREATE POLICY tickets_landlord_select ON public.maintenance_tickets
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.properties p
      WHERE p.id = maintenance_tickets.property_id
        AND p.landlord_id = auth.uid()
    )
  );

-- Vendor: read tickets assigned to them
CREATE POLICY tickets_vendor_select ON public.maintenance_tickets
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.vendors v
      WHERE v.id = maintenance_tickets.assigned_vendor_id
        AND v.profile_id = auth.uid()
    )
  );

-- Vendor: update tickets assigned to them (cannot reassign away from themselves)
CREATE POLICY tickets_vendor_update ON public.maintenance_tickets
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.vendors v
      WHERE v.id = maintenance_tickets.assigned_vendor_id
        AND v.profile_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.vendors v
      WHERE v.id = maintenance_tickets.assigned_vendor_id
        AND v.profile_id = auth.uid()
    )
  );

-- Building manager: full CRUD inside their PM
CREATE POLICY tickets_bm_all ON public.maintenance_tickets
  FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(),'building_manager')
    AND EXISTS (
      SELECT 1 FROM public.properties p
      JOIN public.buildings b ON b.id = p.building_id
      WHERE p.id = maintenance_tickets.property_id
        AND b.pm_id = public.current_pm_id()
    )
  )
  WITH CHECK (
    public.has_role(auth.uid(),'building_manager')
    AND EXISTS (
      SELECT 1 FROM public.properties p
      JOIN public.buildings b ON b.id = p.building_id
      WHERE p.id = maintenance_tickets.property_id
        AND b.pm_id = public.current_pm_id()
    )
  );

-- Super admin: full access
CREATE POLICY tickets_admin_all ON public.maintenance_tickets
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin'))
  WITH CHECK (public.has_role(auth.uid(),'super_admin'));

-- =========================================================================
-- 7) POLICIES — oa_board_members
-- =========================================================================

-- A board member can read their own row
CREATE POLICY oa_self_select ON public.oa_board_members
  FOR SELECT TO authenticated
  USING (profile_id = auth.uid());

-- A board member can read the rest of the roster for their own building
CREATE POLICY oa_same_building_select ON public.oa_board_members
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.oa_board_members me
      WHERE me.building_id = oa_board_members.building_id
        AND me.profile_id  = auth.uid()
    )
  );

-- Building manager: full CRUD on rosters inside their PM
CREATE POLICY oa_bm_all ON public.oa_board_members
  FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(),'building_manager')
    AND EXISTS (
      SELECT 1 FROM public.buildings b
      WHERE b.id = oa_board_members.building_id
        AND b.pm_id = public.current_pm_id()
    )
  )
  WITH CHECK (
    public.has_role(auth.uid(),'building_manager')
    AND EXISTS (
      SELECT 1 FROM public.buildings b
      WHERE b.id = oa_board_members.building_id
        AND b.pm_id = public.current_pm_id()
    )
  );

-- Super admin: full access
CREATE POLICY oa_admin_all ON public.oa_board_members
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin'))
  WITH CHECK (public.has_role(auth.uid(),'super_admin'));
