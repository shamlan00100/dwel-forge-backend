
-- ============ PART 1: ALTER existing tables ============
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_foreigner boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS onboarding_completed boolean NOT NULL DEFAULT false;

ALTER TABLE public.properties
  ADD COLUMN IF NOT EXISTS is_leased boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_owner_occupied boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_vacant_and_seeking boolean NOT NULL DEFAULT true;

ALTER TABLE public.landlords
  ADD COLUMN IF NOT EXISTS is_bahraini_resident boolean NOT NULL DEFAULT true;

ALTER TABLE public.receipt_uploads
  ADD COLUMN IF NOT EXISTS landlord_remarks text,
  ADD COLUMN IF NOT EXISTS ocr_ref_code text;

ALTER TABLE public.vendors
  ADD COLUMN IF NOT EXISTS custom_commission_rate numeric(5,2);

-- ============ PART 2: NEW TABLES ============

-- amenities
CREATE TABLE IF NOT EXISTS public.amenities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  building_id uuid NOT NULL REFERENCES public.buildings(id) ON DELETE CASCADE,
  name text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  offline_comment text,
  opening_time time NOT NULL DEFAULT '08:00:00',
  closing_time time NOT NULL DEFAULT '22:00:00',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.amenities TO authenticated;
GRANT ALL ON public.amenities TO service_role;
ALTER TABLE public.amenities ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS amenities_touch ON public.amenities;
CREATE TRIGGER amenities_touch BEFORE UPDATE ON public.amenities
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE POLICY "amenities_super_admin_all" ON public.amenities
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "amenities_bm_all" ON public.amenities
  FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'building_manager')
    AND building_id IN (SELECT id FROM public.buildings WHERE pm_id = public.current_pm_id())
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'building_manager')
    AND building_id IN (SELECT id FROM public.buildings WHERE pm_id = public.current_pm_id())
  );

CREATE POLICY "amenities_residents_read" ON public.amenities
  FOR SELECT TO authenticated
  USING (
    -- tenant of unit in this building
    EXISTS (
      SELECT 1 FROM public.leases l
      JOIN public.properties p ON p.id = l.property_id
      WHERE p.building_id = amenities.building_id AND l.tenant_id = auth.uid()
    )
    OR
    -- landlord owning a unit in this building
    EXISTS (
      SELECT 1 FROM public.properties p
      WHERE p.building_id = amenities.building_id AND p.landlord_id = auth.uid()
    )
  );

-- amenity_reservations
CREATE TABLE IF NOT EXISTS public.amenity_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  amenity_id uuid NOT NULL REFERENCES public.amenities(id) ON DELETE CASCADE,
  reserved_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reservation_date date NOT NULL,
  start_time time NOT NULL,
  end_time time NOT NULL,
  status text NOT NULL DEFAULT 'confirmed' CHECK (status IN ('pending','confirmed','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_time > start_time)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.amenity_reservations TO authenticated;
GRANT ALL ON public.amenity_reservations TO service_role;
ALTER TABLE public.amenity_reservations ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS amenity_reservations_touch ON public.amenity_reservations;
CREATE TRIGGER amenity_reservations_touch BEFORE UPDATE ON public.amenity_reservations
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE INDEX IF NOT EXISTS idx_amenity_res_amenity ON public.amenity_reservations(amenity_id, reservation_date);
CREATE INDEX IF NOT EXISTS idx_amenity_res_user ON public.amenity_reservations(reserved_by);

CREATE POLICY "amres_super_admin_all" ON public.amenity_reservations
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "amres_bm_all" ON public.amenity_reservations
  FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'building_manager')
    AND amenity_id IN (
      SELECT a.id FROM public.amenities a
      JOIN public.buildings b ON b.id = a.building_id
      WHERE b.pm_id = public.current_pm_id()
    )
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'building_manager')
    AND amenity_id IN (
      SELECT a.id FROM public.amenities a
      JOIN public.buildings b ON b.id = a.building_id
      WHERE b.pm_id = public.current_pm_id()
    )
  );

CREATE POLICY "amres_owner_select" ON public.amenity_reservations
  FOR SELECT TO authenticated
  USING (reserved_by = auth.uid());

CREATE POLICY "amres_owner_insert" ON public.amenity_reservations
  FOR INSERT TO authenticated
  WITH CHECK (
    reserved_by = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.amenities a
      WHERE a.id = amenity_id AND a.is_active = true
        AND (
          EXISTS (SELECT 1 FROM public.leases l JOIN public.properties p ON p.id=l.property_id
                  WHERE p.building_id=a.building_id AND l.tenant_id = auth.uid())
          OR EXISTS (SELECT 1 FROM public.properties p
                     WHERE p.building_id=a.building_id AND p.landlord_id = auth.uid())
        )
    )
  );

CREATE POLICY "amres_owner_update" ON public.amenity_reservations
  FOR UPDATE TO authenticated
  USING (reserved_by = auth.uid())
  WITH CHECK (reserved_by = auth.uid());

CREATE POLICY "amres_owner_delete" ON public.amenity_reservations
  FOR DELETE TO authenticated
  USING (reserved_by = auth.uid());

-- hoa_backlog_plans
CREATE TABLE IF NOT EXISTS public.hoa_backlog_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  landlord_id uuid NOT NULL REFERENCES public.landlords(id) ON DELETE CASCADE,
  building_id uuid NOT NULL REFERENCES public.buildings(id) ON DELETE CASCADE,
  total_backlog_amount numeric(10,3) NOT NULL CHECK (total_backlog_amount >= 0),
  suggested_monthly_add_on numeric(10,3) NOT NULL CHECK (suggested_monthly_add_on >= 0),
  plan_duration_months integer NOT NULL CHECK (plan_duration_months > 0),
  is_active boolean NOT NULL DEFAULT false,
  warnings_count integer NOT NULL DEFAULT 0,
  direct_debit_status text NOT NULL DEFAULT 'inactive'
    CHECK (direct_debit_status IN ('inactive','pending_setup','active')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.hoa_backlog_plans TO authenticated;
GRANT ALL ON public.hoa_backlog_plans TO service_role;
ALTER TABLE public.hoa_backlog_plans ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS hoa_backlog_touch ON public.hoa_backlog_plans;
CREATE TRIGGER hoa_backlog_touch BEFORE UPDATE ON public.hoa_backlog_plans
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE POLICY "hoa_backlog_super_admin_all" ON public.hoa_backlog_plans
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "hoa_backlog_bm_all" ON public.hoa_backlog_plans
  FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'building_manager')
    AND building_id IN (SELECT id FROM public.buildings WHERE pm_id = public.current_pm_id())
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'building_manager')
    AND building_id IN (SELECT id FROM public.buildings WHERE pm_id = public.current_pm_id())
  );

CREATE POLICY "hoa_backlog_landlord_select" ON public.hoa_backlog_plans
  FOR SELECT TO authenticated
  USING (landlord_id = auth.uid());

CREATE POLICY "hoa_backlog_landlord_update" ON public.hoa_backlog_plans
  FOR UPDATE TO authenticated
  USING (landlord_id = auth.uid())
  WITH CHECK (landlord_id = auth.uid());

-- agm_proxies
CREATE TABLE IF NOT EXISTS public.agm_proxies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  building_id uuid NOT NULL REFERENCES public.buildings(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  proxy_holder_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  meeting_date date NOT NULL,
  agenda_votes jsonb NOT NULL DEFAULT '{}'::jsonb,
  document_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.agm_proxies TO authenticated;
GRANT ALL ON public.agm_proxies TO service_role;
ALTER TABLE public.agm_proxies ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS agm_proxies_touch ON public.agm_proxies;
CREATE TRIGGER agm_proxies_touch BEFORE UPDATE ON public.agm_proxies
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE INDEX IF NOT EXISTS idx_agm_proxies_building ON public.agm_proxies(building_id, meeting_date);

CREATE POLICY "agm_super_admin_all" ON public.agm_proxies
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "agm_bm_all" ON public.agm_proxies
  FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'building_manager')
    AND building_id IN (SELECT id FROM public.buildings WHERE pm_id = public.current_pm_id())
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'building_manager')
    AND building_id IN (SELECT id FROM public.buildings WHERE pm_id = public.current_pm_id())
  );

CREATE POLICY "agm_owner_select" ON public.agm_proxies
  FOR SELECT TO authenticated
  USING (owner_id = auth.uid() OR proxy_holder_id = auth.uid());

CREATE POLICY "agm_owner_insert" ON public.agm_proxies
  FOR INSERT TO authenticated
  WITH CHECK (
    owner_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.properties p
      WHERE p.building_id = agm_proxies.building_id AND p.landlord_id = auth.uid()
    )
  );

CREATE POLICY "agm_owner_update" ON public.agm_proxies
  FOR UPDATE TO authenticated
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

CREATE POLICY "agm_owner_delete" ON public.agm_proxies
  FOR DELETE TO authenticated
  USING (owner_id = auth.uid());
