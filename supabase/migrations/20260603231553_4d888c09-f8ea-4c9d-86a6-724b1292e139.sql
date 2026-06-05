
-- Helper: is the current user a tenant on this property?
CREATE OR REPLACE FUNCTION public.is_tenant_of_property(p_property uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.leases l
    WHERE l.property_id = p_property AND l.tenant_id = auth.uid()
  );
$$;

-- Helper: is the current user the landlord of the property attached to this lease?
CREATE OR REPLACE FUNCTION public.is_landlord_of_lease(p_lease uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.leases l
    JOIN public.properties p ON p.id = l.property_id
    WHERE l.id = p_lease AND p.landlord_id = auth.uid()
  );
$$;

-- Helper: does the current building-manager PM cover this profile (as tenant or landlord)?
CREATE OR REPLACE FUNCTION public.bm_can_see_profile(p_profile uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.leases l
    JOIN public.properties p ON p.id = l.property_id
    JOIN public.buildings b ON b.id = p.building_id
    WHERE b.pm_id = public.current_pm_id()
      AND (l.tenant_id = p_profile OR p.landlord_id = p_profile)
  );
$$;

-- Helper: does the current BM PM cover this property (via its building)?
CREATE OR REPLACE FUNCTION public.bm_can_see_property(p_property uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.properties p
    JOIN public.buildings b ON b.id = p.building_id
    WHERE p.id = p_property AND b.pm_id = public.current_pm_id()
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_tenant_of_property(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_landlord_of_lease(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.bm_can_see_profile(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.bm_can_see_property(uuid) TO authenticated;

-- Rewrite recursive policies
DROP POLICY IF EXISTS properties_tenant_select ON public.properties;
CREATE POLICY properties_tenant_select ON public.properties
  FOR SELECT TO authenticated
  USING (public.is_tenant_of_property(id));

DROP POLICY IF EXISTS leases_landlord_select ON public.leases;
CREATE POLICY leases_landlord_select ON public.leases
  FOR SELECT TO authenticated
  USING (public.is_landlord_of_lease(id));

DROP POLICY IF EXISTS profiles_bm_select ON public.profiles;
CREATE POLICY profiles_bm_select ON public.profiles
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'building_manager') AND public.bm_can_see_profile(id));

DROP POLICY IF EXISTS tenants_bm_select ON public.tenants;
CREATE POLICY tenants_bm_select ON public.tenants
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'building_manager') AND public.bm_can_see_profile(id));

DROP POLICY IF EXISTS landlords_bm_select ON public.landlords;
CREATE POLICY landlords_bm_select ON public.landlords
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'building_manager') AND public.bm_can_see_profile(id));

DROP POLICY IF EXISTS leases_bm_all ON public.leases;
CREATE POLICY leases_bm_all ON public.leases
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'building_manager') AND public.bm_can_see_property(property_id))
  WITH CHECK (public.has_role(auth.uid(),'building_manager') AND public.bm_can_see_property(property_id));

DROP POLICY IF EXISTS properties_bm_all ON public.properties;
CREATE POLICY properties_bm_all ON public.properties
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'building_manager') AND EXISTS (
    SELECT 1 FROM public.buildings b WHERE b.id = properties.building_id AND b.pm_id = public.current_pm_id()
  ))
  WITH CHECK (public.has_role(auth.uid(),'building_manager') AND EXISTS (
    SELECT 1 FROM public.buildings b WHERE b.id = properties.building_id AND b.pm_id = public.current_pm_id()
  ));

-- Delete the stale test tenant account; keep manager@dwel.io
DELETE FROM auth.users WHERE email = 'e.shamlan@gmail.com';
