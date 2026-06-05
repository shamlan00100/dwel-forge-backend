
-- Self-insert policies so users can register their role-specific profile row
DROP POLICY IF EXISTS "tenants_self_insert" ON public.tenants;
CREATE POLICY "tenants_self_insert" ON public.tenants
  FOR INSERT TO authenticated WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS "landlords_self_insert" ON public.landlords;
CREATE POLICY "landlords_self_insert" ON public.landlords
  FOR INSERT TO authenticated WITH CHECK (id = auth.uid());

-- Atomic tenant claim: ensures tenants row, creates lease, marks property leased
CREATE OR REPLACE FUNCTION public.tenant_claim_unit(p_unit_key text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_property record;
  v_lease_id uuid;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT id, landlord_id, is_leased
    INTO v_property
    FROM public.properties
   WHERE unit_key = p_unit_key
   LIMIT 1;

  IF v_property.id IS NULL THEN
    RAISE EXCEPTION 'Invalid unit key';
  END IF;

  -- Ensure tenants row
  INSERT INTO public.tenants (id) VALUES (v_user)
    ON CONFLICT (id) DO NOTHING;

  -- Reuse existing lease if any, else create
  SELECT id INTO v_lease_id FROM public.leases
   WHERE property_id = v_property.id AND tenant_id = v_user
   LIMIT 1;

  IF v_lease_id IS NULL THEN
    INSERT INTO public.leases (property_id, tenant_id, start_date, end_date, monthly_rent)
    VALUES (v_property.id, v_user, current_date, current_date + interval '1 year', 0)
    RETURNING id INTO v_lease_id;
  END IF;

  UPDATE public.properties
     SET is_leased = true, is_vacant_and_seeking = false, status = 'occupied'
   WHERE id = v_property.id;

  RETURN jsonb_build_object('property_id', v_property.id, 'lease_id', v_lease_id);
END;
$$;

GRANT EXECUTE ON FUNCTION public.tenant_claim_unit(text) TO authenticated;

-- Landlord building lookup helper
CREATE OR REPLACE FUNCTION public.landlord_link_building(p_building_code text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_building_id uuid;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT id INTO v_building_id FROM public.buildings WHERE building_code = p_building_code LIMIT 1;
  IF v_building_id IS NULL THEN
    RAISE EXCEPTION 'Invalid building code';
  END IF;

  INSERT INTO public.landlords (id) VALUES (v_user)
    ON CONFLICT (id) DO NOTHING;

  RETURN v_building_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.landlord_link_building(text) TO authenticated;
