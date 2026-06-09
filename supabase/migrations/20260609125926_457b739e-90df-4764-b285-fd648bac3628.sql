
-- ============================================================
-- 1) Schema: allow empty manager-created units
-- ============================================================
ALTER TABLE public.properties ALTER COLUMN landlord_id DROP NOT NULL;
ALTER TABLE public.properties ALTER COLUMN unit_mode DROP NOT NULL;
ALTER TABLE public.properties ALTER COLUMN unit_mode DROP DEFAULT;
ALTER TABLE public.properties DROP CONSTRAINT IF EXISTS properties_unit_mode_check;
ALTER TABLE public.properties ADD CONSTRAINT properties_unit_mode_check
  CHECK (unit_mode IS NULL OR unit_mode IN ('residential','investment'));

-- ============================================================
-- 2) Non-recursive RLS helpers (SECURITY DEFINER bypasses RLS internally)
-- ============================================================
CREATE OR REPLACE FUNCTION public.is_pm_of_building(p_building uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.buildings b
    WHERE b.id = p_building AND b.pm_id = public.current_pm_id()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_owner_in_building(p_building uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.properties p
    WHERE p.building_id = p_building AND p.landlord_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_tenant_in_building(p_building uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.leases l
    JOIN public.properties p ON p.id = l.property_id
    WHERE p.building_id = p_building AND l.tenant_id = auth.uid()
  );
$$;

-- ============================================================
-- 3) Replace recursive policies
-- ============================================================
DROP POLICY IF EXISTS buildings_landlord_select ON public.buildings;
DROP POLICY IF EXISTS buildings_tenant_select ON public.buildings;
DROP POLICY IF EXISTS buildings_bm_all ON public.buildings;

CREATE POLICY buildings_bm_all ON public.buildings FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'building_manager') AND pm_id = public.current_pm_id())
  WITH CHECK (has_role(auth.uid(), 'building_manager') AND pm_id = public.current_pm_id());

CREATE POLICY buildings_landlord_select ON public.buildings FOR SELECT TO authenticated
  USING (public.is_owner_in_building(id));

CREATE POLICY buildings_tenant_select ON public.buildings FOR SELECT TO authenticated
  USING (public.is_tenant_in_building(id));

DROP POLICY IF EXISTS properties_bm_all ON public.properties;
CREATE POLICY properties_bm_all ON public.properties FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'building_manager') AND public.is_pm_of_building(building_id))
  WITH CHECK (has_role(auth.uid(), 'building_manager') AND public.is_pm_of_building(building_id));

DROP POLICY IF EXISTS unit_invites_pm_all ON public.unit_invites;
CREATE POLICY unit_invites_pm_all ON public.unit_invites FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'building_manager') AND public.is_pm_of_building(building_id))
  WITH CHECK (has_role(auth.uid(), 'building_manager') AND public.is_pm_of_building(building_id));

-- ============================================================
-- 4) pm_add_empty_unit: create truly empty unit
-- ============================================================
CREATE OR REPLACE FUNCTION public.pm_add_empty_unit(p_building_id uuid, p_unit_number text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_user uuid := auth.uid();
  v_property_id uuid;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT public.has_role(v_user, 'building_manager') THEN
    RAISE EXCEPTION 'Only building managers can create units';
  END IF;
  IF p_building_id IS NULL THEN RAISE EXCEPTION 'Building is required'; END IF;
  IF p_unit_number IS NULL OR btrim(p_unit_number) = '' THEN
    RAISE EXCEPTION 'Unit number is required';
  END IF;
  IF NOT public.is_pm_of_building(p_building_id) THEN
    RAISE EXCEPTION 'Not your building';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.properties
    WHERE building_id = p_building_id AND unit_number = btrim(p_unit_number)
  ) THEN
    RAISE EXCEPTION 'Unit number already exists in this building';
  END IF;

  INSERT INTO public.properties (
    building_id, unit_number, landlord_id, status,
    is_leased, is_owner_occupied, is_vacant_and_seeking, unit_mode
  ) VALUES (
    p_building_id, btrim(p_unit_number), NULL, 'vacant'::property_status,
    false, false, true, NULL
  ) RETURNING id INTO v_property_id;

  RETURN v_property_id;
END;
$$;

-- ============================================================
-- 5) Block legacy direct paths
-- ============================================================
CREATE OR REPLACE FUNCTION public.landlord_add_unit(p_building_id uuid, p_unit_number text, p_mode text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  RAISE EXCEPTION 'Units are created by the building manager. Ask your manager to add the unit and send you an invite.';
END;
$$;

CREATE OR REPLACE FUNCTION public.landlord_link_building(p_building_code text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  RAISE EXCEPTION 'Owners join a building by accepting their manager''s invite. Direct linking is disabled.';
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_claim_unit(p_unit_key text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  RAISE EXCEPTION 'Tenants join a unit by accepting their owner''s invite. Direct claim is disabled.';
END;
$$;

-- ============================================================
-- 6) Drop obsolete pm_invite_unit_owner overload (4-arg, no phone)
-- ============================================================
DROP FUNCTION IF EXISTS public.pm_invite_unit_owner(uuid, text, text, integer);

-- Ensure the canonical overload uses is_pm_of_building helper
CREATE OR REPLACE FUNCTION public.pm_invite_unit_owner(
  p_property_id uuid, p_email text, p_full_name text DEFAULT NULL::text,
  p_phone text DEFAULT NULL::text, p_expires_days integer DEFAULT 30
)
RETURNS TABLE(id uuid, token text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_user uuid := auth.uid();
  v_property record;
  v_token text;
  v_id uuid;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT public.has_role(v_user, 'building_manager') THEN
    RAISE EXCEPTION 'Only building managers can invite owners';
  END IF;
  IF p_email IS NULL OR btrim(p_email) = '' THEN RAISE EXCEPTION 'Email is required'; END IF;

  SELECT p.id, p.building_id, p.landlord_id
    INTO v_property
    FROM public.properties p
   WHERE p.id = p_property_id;
  IF v_property.id IS NULL THEN RAISE EXCEPTION 'Unit not found'; END IF;
  IF NOT public.is_pm_of_building(v_property.building_id) THEN
    RAISE EXCEPTION 'Not your building';
  END IF;
  IF v_property.landlord_id IS NOT NULL THEN
    RAISE EXCEPTION 'Unit already has an owner';
  END IF;

  DELETE FROM public.unit_invites
   WHERE property_id = p_property_id AND used_at IS NULL AND invited_role = 'landlord';

  v_token := rtrim(replace(replace(encode(gen_random_bytes(24), 'base64'), '/', '_'), '+', '-'), '=');

  INSERT INTO public.unit_invites (
    property_id, building_id, email, full_name, invited_phone, invited_role,
    token, created_by, expires_at
  ) VALUES (
    p_property_id, v_property.building_id, lower(btrim(p_email)),
    NULLIF(btrim(p_full_name), ''), NULLIF(btrim(p_phone), ''), 'landlord',
    v_token, v_user, now() + (COALESCE(p_expires_days, 30) || ' days')::interval
  ) RETURNING unit_invites.id INTO v_id;

  RETURN QUERY SELECT v_id, v_token;
END;
$$;

-- ============================================================
-- 7) Tighten function execution permissions
-- ============================================================
REVOKE EXECUTE ON FUNCTION public.bm_can_see_property(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.bm_can_see_profile(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.current_pm_id() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_pm_of_building(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_owner_in_building(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_tenant_in_building(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.pm_add_empty_unit(uuid, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.pm_invite_unit_owner(uuid, text, text, text, integer) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.accept_unit_invite(text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.landlord_set_unit_mode(uuid, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.landlord_invite_tenant(uuid, text, text, text, integer) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.landlord_add_unit(uuid, text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.landlord_link_building(text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.tenant_claim_unit(text) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.pm_add_empty_unit(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.pm_invite_unit_owner(uuid, text, text, text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_unit_invite(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.landlord_set_unit_mode(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.landlord_invite_tenant(uuid, text, text, text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.landlord_add_unit(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.landlord_link_building(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.tenant_claim_unit(text) TO authenticated;
