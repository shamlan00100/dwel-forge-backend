
CREATE OR REPLACE FUNCTION public.pm_invite_unit_owner(p_property_id uuid, p_email text, p_full_name text DEFAULT NULL::text, p_phone text DEFAULT NULL::text, p_expires_days integer DEFAULT 30)
 RETURNS TABLE(id uuid, token text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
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

  v_token := rtrim(replace(replace(encode(extensions.gen_random_bytes(24), 'base64'), '/', '_'), '+', '-'), '=');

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
$function$;

CREATE OR REPLACE FUNCTION public.landlord_invite_tenant(p_property_id uuid, p_email text, p_full_name text DEFAULT NULL::text, p_phone text DEFAULT NULL::text, p_expires_days integer DEFAULT 30)
 RETURNS TABLE(id uuid, token text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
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

  v_token := rtrim(replace(replace(encode(extensions.gen_random_bytes(24), 'base64'), '/', '_'), '+', '-'), '=');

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
