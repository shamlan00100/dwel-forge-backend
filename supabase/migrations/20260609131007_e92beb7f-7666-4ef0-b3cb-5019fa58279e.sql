
-- Bulk empty units
CREATE OR REPLACE FUNCTION public.pm_add_empty_units_bulk(
  p_building_id uuid,
  p_unit_numbers text[]
)
RETURNS TABLE(created int, skipped int)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_clean text[];
  v_existing int;
  v_inserted int;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT public.has_role(v_user, 'building_manager') THEN
    RAISE EXCEPTION 'Only building managers can create units';
  END IF;
  IF p_building_id IS NULL THEN RAISE EXCEPTION 'Building is required'; END IF;
  IF NOT public.is_pm_of_building(p_building_id) THEN
    RAISE EXCEPTION 'Not your building';
  END IF;
  IF p_unit_numbers IS NULL OR array_length(p_unit_numbers, 1) IS NULL THEN
    RAISE EXCEPTION 'No unit numbers provided';
  END IF;
  IF array_length(p_unit_numbers, 1) > 500 THEN
    RAISE EXCEPTION 'Cannot create more than 500 units at once';
  END IF;

  -- normalize + dedupe + drop blanks
  SELECT array_agg(DISTINCT btrim(x))
    INTO v_clean
    FROM unnest(p_unit_numbers) AS x
   WHERE btrim(x) <> '';

  IF v_clean IS NULL OR array_length(v_clean, 1) IS NULL THEN
    RAISE EXCEPTION 'No valid unit numbers';
  END IF;

  WITH ins AS (
    INSERT INTO public.properties (
      building_id, unit_number, landlord_id, status,
      is_leased, is_owner_occupied, is_vacant_and_seeking, unit_mode
    )
    SELECT p_building_id, u, NULL, 'vacant'::property_status,
           false, false, true, NULL
      FROM unnest(v_clean) AS u
    ON CONFLICT (building_id, unit_number) DO NOTHING
    RETURNING 1
  )
  SELECT count(*) INTO v_inserted FROM ins;

  v_existing := array_length(v_clean, 1) - v_inserted;
  RETURN QUERY SELECT v_inserted, v_existing;
END;
$$;

REVOKE ALL ON FUNCTION public.pm_add_empty_units_bulk(uuid, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pm_add_empty_units_bulk(uuid, text[]) TO authenticated;

-- Admin auto-accept (service role only)
CREATE OR REPLACE FUNCTION public.admin_accept_invite_for(
  p_token text,
  p_user_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_invite record;
  v_lease_id uuid;
BEGIN
  -- must be called with service_role
  IF current_setting('request.jwt.claims', true)::jsonb->>'role' IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'admin_accept_invite_for is service-role only';
  END IF;
  IF p_user_id IS NULL THEN RAISE EXCEPTION 'user_id required'; END IF;

  SELECT * INTO v_invite FROM public.unit_invites WHERE token = btrim(p_token);
  IF v_invite.id IS NULL THEN RAISE EXCEPTION 'Invite not found'; END IF;
  IF v_invite.used_at IS NOT NULL THEN RAISE EXCEPTION 'Invite already used'; END IF;
  IF v_invite.expires_at <= now() THEN RAISE EXCEPTION 'Invite has expired'; END IF;

  IF v_invite.invited_role = 'landlord' THEN
    INSERT INTO public.profiles (id, full_name, role)
      VALUES (p_user_id, COALESCE(v_invite.full_name, v_invite.email), 'landlord')
      ON CONFLICT (id) DO UPDATE SET role = 'landlord';
    INSERT INTO public.landlords (id) VALUES (p_user_id) ON CONFLICT (id) DO NOTHING;
    INSERT INTO public.user_roles (user_id, role) VALUES (p_user_id, 'landlord')
      ON CONFLICT (user_id, role) DO NOTHING;

    UPDATE public.properties
       SET landlord_id = p_user_id,
           unit_mode = NULL,
           is_owner_occupied = false,
           is_leased = false,
           is_vacant_and_seeking = true,
           status = 'vacant'::property_status
     WHERE id = v_invite.property_id
       AND landlord_id IS NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'Unit is no longer available'; END IF;

  ELSIF v_invite.invited_role = 'tenant' THEN
    INSERT INTO public.profiles (id, full_name, role)
      VALUES (p_user_id, COALESCE(v_invite.full_name, v_invite.email), 'tenant')
      ON CONFLICT (id) DO NOTHING;
    INSERT INTO public.tenants (id) VALUES (p_user_id) ON CONFLICT (id) DO NOTHING;
    INSERT INTO public.user_roles (user_id, role) VALUES (p_user_id, 'tenant')
      ON CONFLICT (user_id, role) DO NOTHING;

    SELECT id INTO v_lease_id FROM public.leases
     WHERE property_id = v_invite.property_id AND tenant_id = p_user_id
     LIMIT 1;
    IF v_lease_id IS NULL THEN
      INSERT INTO public.leases (property_id, tenant_id, start_date, end_date, monthly_rent)
      VALUES (v_invite.property_id, p_user_id, current_date, current_date + interval '1 year', 0)
      RETURNING id INTO v_lease_id;
    END IF;

    UPDATE public.properties
       SET is_leased = true,
           is_owner_occupied = false,
           is_vacant_and_seeking = false,
           status = 'occupied'::property_status,
           unit_mode = 'investment'
     WHERE id = v_invite.property_id;
  ELSE
    RAISE EXCEPTION 'Unsupported invite role';
  END IF;

  UPDATE public.unit_invites
     SET used_at = now(), used_by = p_user_id
   WHERE id = v_invite.id;

  RETURN jsonb_build_object(
    'role', v_invite.invited_role,
    'property_id', v_invite.property_id,
    'lease_id', v_lease_id,
    'user_id', p_user_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_accept_invite_for(text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_accept_invite_for(text, uuid) TO service_role;
