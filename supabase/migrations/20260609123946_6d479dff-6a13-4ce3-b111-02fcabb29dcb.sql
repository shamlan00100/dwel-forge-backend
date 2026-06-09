
-- 1) PM creates an empty unit
CREATE OR REPLACE FUNCTION public.pm_add_empty_unit(p_building_id uuid, p_unit_number text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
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
  IF NOT EXISTS (
    SELECT 1 FROM public.buildings
    WHERE id = p_building_id AND pm_id = public.current_pm_id()
  ) THEN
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
  )
  RETURNING id INTO v_property_id;

  RETURN v_property_id;
END;
$function$;

-- 2) Block landlord self-creation paths
CREATE OR REPLACE FUNCTION public.landlord_add_unit(p_building_id uuid, p_unit_number text, p_mode text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  RAISE EXCEPTION 'Units are created by the building manager. Ask your manager to add the unit and send you an invite.';
END;
$function$;

CREATE OR REPLACE FUNCTION public.landlord_link_building(p_building_code text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  RAISE EXCEPTION 'Owners join a building by accepting their manager''s invite. Direct linking is disabled.';
END;
$function$;

-- 3) accept_unit_invite: reset mode on landlord accept; set investment on tenant accept
CREATE OR REPLACE FUNCTION public.accept_unit_invite(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_invite record;
  v_lease_id uuid;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF p_token IS NULL OR btrim(p_token) = '' THEN RAISE EXCEPTION 'Missing invite token'; END IF;

  SELECT * INTO v_invite FROM public.unit_invites WHERE token = btrim(p_token);
  IF v_invite.id IS NULL THEN RAISE EXCEPTION 'Invite not found'; END IF;
  IF v_invite.used_at IS NOT NULL THEN RAISE EXCEPTION 'Invite already used'; END IF;
  IF v_invite.expires_at <= now() THEN RAISE EXCEPTION 'Invite has expired'; END IF;
  IF lower(v_invite.email) <> v_email THEN
    RAISE EXCEPTION 'This invite was sent to a different email address';
  END IF;

  IF v_invite.invited_role = 'landlord' THEN
    INSERT INTO public.landlords (id) VALUES (v_user) ON CONFLICT (id) DO NOTHING;
    INSERT INTO public.user_roles (user_id, role) VALUES (v_user, 'landlord')
      ON CONFLICT (user_id, role) DO NOTHING;
    UPDATE public.profiles SET role = 'landlord' WHERE id = v_user;

    UPDATE public.properties
       SET landlord_id = v_user,
           unit_mode = NULL,
           is_owner_occupied = false,
           is_leased = false,
           is_vacant_and_seeking = true,
           status = 'vacant'::property_status
     WHERE id = v_invite.property_id
       AND landlord_id IS NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'Unit is no longer available'; END IF;

  ELSIF v_invite.invited_role = 'tenant' THEN
    INSERT INTO public.tenants (id) VALUES (v_user) ON CONFLICT (id) DO NOTHING;
    INSERT INTO public.user_roles (user_id, role) VALUES (v_user, 'tenant')
      ON CONFLICT (user_id, role) DO NOTHING;
    UPDATE public.profiles SET role = 'tenant' WHERE id = v_user
      AND role NOT IN ('landlord','building_manager','super_admin');

    SELECT id INTO v_lease_id FROM public.leases
     WHERE property_id = v_invite.property_id AND tenant_id = v_user
     LIMIT 1;

    IF v_lease_id IS NULL THEN
      INSERT INTO public.leases (property_id, tenant_id, start_date, end_date, monthly_rent)
      VALUES (v_invite.property_id, v_user, current_date, current_date + interval '1 year', 0)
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
     SET used_at = now(), used_by = v_user
   WHERE id = v_invite.id;

  RETURN jsonb_build_object(
    'role', v_invite.invited_role,
    'property_id', v_invite.property_id,
    'lease_id', v_lease_id
  );
END;
$function$;

-- 4) landlord_invite_tenant: require unit_mode = 'investment'
CREATE OR REPLACE FUNCTION public.landlord_invite_tenant(p_property_id uuid, p_email text, p_full_name text DEFAULT NULL::text, p_phone text DEFAULT NULL::text, p_expires_days integer DEFAULT 30)
RETURNS TABLE(id uuid, token text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_property record;
  v_token text;
  v_id uuid;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF p_email IS NULL OR btrim(p_email) = '' THEN RAISE EXCEPTION 'Email is required'; END IF;

  SELECT id, building_id, landlord_id, unit_mode
    INTO v_property
    FROM public.properties
   WHERE id = p_property_id;
  IF v_property.id IS NULL THEN RAISE EXCEPTION 'Unit not found'; END IF;
  IF v_property.landlord_id <> v_user THEN
    RAISE EXCEPTION 'Not your unit';
  END IF;
  IF COALESCE(v_property.unit_mode, '') <> 'investment' THEN
    RAISE EXCEPTION 'Set this unit to Investment before inviting a tenant';
  END IF;

  DELETE FROM public.unit_invites
   WHERE property_id = p_property_id AND used_at IS NULL AND invited_role = 'tenant';

  v_token := rtrim(replace(replace(encode(gen_random_bytes(24), 'base64'), '/', '_'), '+', '-'), '=');

  INSERT INTO public.unit_invites (
    property_id, building_id, email, full_name, invited_phone, invited_role,
    token, created_by, expires_at
  ) VALUES (
    p_property_id, v_property.building_id, lower(btrim(p_email)),
    NULLIF(btrim(p_full_name), ''), NULLIF(btrim(p_phone), ''), 'tenant',
    v_token, v_user, now() + (COALESCE(p_expires_days, 30) || ' days')::interval
  ) RETURNING unit_invites.id INTO v_id;

  RETURN QUERY SELECT v_id, v_token;
END;
$function$;
