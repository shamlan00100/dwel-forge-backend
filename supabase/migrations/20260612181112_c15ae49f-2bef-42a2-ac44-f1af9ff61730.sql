
-- =========================================================
-- PART 1: stop destroying lease data on invite acceptance
-- =========================================================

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
  v_old_tenant uuid;
  v_has_lease boolean;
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
       SET landlord_id = v_user
     WHERE id = v_invite.property_id
       AND landlord_id IS NULL;
    IF NOT FOUND
       AND NOT EXISTS (SELECT 1 FROM public.properties
                        WHERE id = v_invite.property_id AND landlord_id = v_user)
    THEN
      RAISE EXCEPTION 'Unit is no longer available';
    END IF;

    -- Only reset to vacant when no lease exists yet. If a lease exists
    -- (e.g. pre-imported by the PM), keep occupied/investment state.
    SELECT EXISTS (SELECT 1 FROM public.leases WHERE property_id = v_invite.property_id)
      INTO v_has_lease;

    IF v_has_lease THEN
      UPDATE public.properties
         SET is_leased = true,
             is_owner_occupied = false,
             is_vacant_and_seeking = false,
             status = 'occupied'::property_status,
             unit_mode = COALESCE(unit_mode, 'investment')
       WHERE id = v_invite.property_id;
    ELSE
      UPDATE public.properties
         SET unit_mode = NULL,
             is_owner_occupied = false,
             is_leased = false,
             is_vacant_and_seeking = true,
             status = 'vacant'::property_status
       WHERE id = v_invite.property_id;
    END IF;

  ELSIF v_invite.invited_role = 'tenant' THEN
    INSERT INTO public.tenants (id) VALUES (v_user) ON CONFLICT (id) DO NOTHING;
    INSERT INTO public.user_roles (user_id, role) VALUES (v_user, 'tenant')
      ON CONFLICT (user_id, role) DO NOTHING;
    UPDATE public.profiles SET role = 'tenant' WHERE id = v_user
      AND role NOT IN ('landlord','building_manager','super_admin');

    -- Reuse the most recent lease for this property if one exists.
    -- Preserve start_date, end_date, monthly_rent, moj_registration_ref.
    SELECT id, tenant_id INTO v_lease_id, v_old_tenant
      FROM public.leases
     WHERE property_id = v_invite.property_id
     ORDER BY created_at DESC LIMIT 1;

    IF v_lease_id IS NOT NULL THEN
      IF v_old_tenant <> v_user THEN
        UPDATE public.leases SET tenant_id = v_user WHERE id = v_lease_id;
      END IF;
    ELSE
      -- No prior lease — fall back to a placeholder so the unit can be used.
      INSERT INTO public.leases (property_id, tenant_id, start_date, end_date, monthly_rent)
      VALUES (v_invite.property_id, v_user, current_date, current_date + interval '1 year', 0)
      RETURNING id INTO v_lease_id;
    END IF;

    UPDATE public.properties
       SET is_leased = true,
           is_owner_occupied = false,
           is_vacant_and_seeking = false,
           status = 'occupied'::property_status,
           unit_mode = COALESCE(unit_mode, 'investment')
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


CREATE OR REPLACE FUNCTION public.admin_accept_invite_for(p_token text, p_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_invite record;
  v_lease_id uuid;
  v_old_tenant uuid;
  v_has_lease boolean;
BEGIN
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
       SET landlord_id = p_user_id
     WHERE id = v_invite.property_id
       AND landlord_id IS NULL;
    IF NOT FOUND
       AND NOT EXISTS (SELECT 1 FROM public.properties
                        WHERE id = v_invite.property_id AND landlord_id = p_user_id)
    THEN
      RAISE EXCEPTION 'Unit is no longer available';
    END IF;

    SELECT EXISTS (SELECT 1 FROM public.leases WHERE property_id = v_invite.property_id)
      INTO v_has_lease;

    IF v_has_lease THEN
      UPDATE public.properties
         SET is_leased = true,
             is_owner_occupied = false,
             is_vacant_and_seeking = false,
             status = 'occupied'::property_status,
             unit_mode = COALESCE(unit_mode, 'investment')
       WHERE id = v_invite.property_id;
    ELSE
      UPDATE public.properties
         SET unit_mode = NULL,
             is_owner_occupied = false,
             is_leased = false,
             is_vacant_and_seeking = true,
             status = 'vacant'::property_status
       WHERE id = v_invite.property_id;
    END IF;

  ELSIF v_invite.invited_role = 'tenant' THEN
    INSERT INTO public.profiles (id, full_name, role)
      VALUES (p_user_id, COALESCE(v_invite.full_name, v_invite.email), 'tenant')
      ON CONFLICT (id) DO NOTHING;
    INSERT INTO public.tenants (id) VALUES (p_user_id) ON CONFLICT (id) DO NOTHING;
    INSERT INTO public.user_roles (user_id, role) VALUES (p_user_id, 'tenant')
      ON CONFLICT (user_id, role) DO NOTHING;

    SELECT id, tenant_id INTO v_lease_id, v_old_tenant
      FROM public.leases
     WHERE property_id = v_invite.property_id
     ORDER BY created_at DESC LIMIT 1;

    IF v_lease_id IS NOT NULL THEN
      IF v_old_tenant <> p_user_id THEN
        UPDATE public.leases SET tenant_id = p_user_id WHERE id = v_lease_id;
      END IF;
    ELSE
      INSERT INTO public.leases (property_id, tenant_id, start_date, end_date, monthly_rent)
      VALUES (v_invite.property_id, p_user_id, current_date, current_date + interval '1 year', 0)
      RETURNING id INTO v_lease_id;
    END IF;

    UPDATE public.properties
       SET is_leased = true,
           is_owner_occupied = false,
           is_vacant_and_seeking = false,
           status = 'occupied'::property_status,
           unit_mode = COALESCE(unit_mode, 'investment')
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
$function$;


-- =========================================================
-- PART 2: PM bulk-import RPC (one row per unit, atomic)
-- =========================================================

CREATE OR REPLACE FUNCTION public.pm_import_unit_row(
  p_building_id uuid,
  p_unit_number text,
  p_area_sqm numeric,
  p_unit_mode text,
  p_owner_id uuid,
  p_owner_full_name text,
  p_owner_phone text,
  p_owner_cpr text,
  p_owner_iban text,
  p_tenant_id uuid,
  p_tenant_full_name text,
  p_tenant_phone text,
  p_tenant_cpr text,
  p_lease_start date,
  p_lease_end date,
  p_monthly_rent numeric,
  p_moj_ref text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_property_id uuid;
  v_lease_id uuid;
  v_unit text := btrim(coalesce(p_unit_number,''));
  v_mode text;
  v_existing_landlord uuid;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT public.has_role(v_user, 'building_manager') THEN
    RAISE EXCEPTION 'Only building managers can import';
  END IF;
  IF NOT public.is_pm_of_building(p_building_id) THEN
    RAISE EXCEPTION 'Not your building';
  END IF;
  IF v_unit = '' THEN RAISE EXCEPTION 'unit_number is required'; END IF;
  IF p_area_sqm IS NULL OR p_area_sqm <= 0 THEN
    RAISE EXCEPTION 'area_sqm must be greater than 0';
  END IF;

  v_mode := CASE
    WHEN lower(coalesce(p_unit_mode,'investor')) IN ('resident','residential','owner') THEN 'residential'
    ELSE 'investment'
  END;

  -- Upsert property by (building_id, unit_number)
  SELECT id, landlord_id INTO v_property_id, v_existing_landlord
    FROM public.properties
   WHERE building_id = p_building_id AND unit_number = v_unit;

  IF v_property_id IS NULL THEN
    INSERT INTO public.properties (
      building_id, unit_number, area_sqm, unit_mode,
      status, is_leased, is_owner_occupied, is_vacant_and_seeking
    ) VALUES (
      p_building_id, v_unit, p_area_sqm, v_mode,
      'vacant'::property_status, false, false, true
    ) RETURNING id INTO v_property_id;
  ELSE
    UPDATE public.properties
       SET area_sqm = p_area_sqm,
           unit_mode = COALESCE(unit_mode, v_mode)
     WHERE id = v_property_id;
  END IF;

  -- Owner (pre-provisioned auth.users id passed in by server fn)
  IF p_owner_id IS NOT NULL THEN
    INSERT INTO public.profiles (id, full_name, role)
      VALUES (
        p_owner_id,
        COALESCE(NULLIF(btrim(p_owner_full_name),''), 'Owner'),
        'landlord'
      )
    ON CONFLICT (id) DO UPDATE SET
      full_name = COALESCE(NULLIF(btrim(EXCLUDED.full_name),''), public.profiles.full_name),
      role = CASE
        WHEN public.profiles.role IN ('super_admin','building_manager') THEN public.profiles.role
        ELSE 'landlord'
      END;

    UPDATE public.profiles
       SET phone = COALESCE(NULLIF(btrim(p_owner_phone),''), phone),
           cpr_number = COALESCE(NULLIF(btrim(p_owner_cpr),''), cpr_number)
     WHERE id = p_owner_id;

    INSERT INTO public.landlords (id, iban)
      VALUES (p_owner_id, NULLIF(btrim(p_owner_iban),''))
      ON CONFLICT (id) DO UPDATE
        SET iban = COALESCE(EXCLUDED.iban, public.landlords.iban);

    INSERT INTO public.user_roles (user_id, role) VALUES (p_owner_id, 'landlord')
      ON CONFLICT (user_id, role) DO NOTHING;

    IF v_existing_landlord IS NULL OR v_existing_landlord = p_owner_id THEN
      UPDATE public.properties
         SET landlord_id = p_owner_id
       WHERE id = v_property_id;
    ELSE
      RAISE EXCEPTION 'Unit already has a different owner assigned';
    END IF;
  END IF;

  -- Tenant + lease (only if tenant_id provided)
  IF p_tenant_id IS NOT NULL THEN
    INSERT INTO public.profiles (id, full_name, role)
      VALUES (
        p_tenant_id,
        COALESCE(NULLIF(btrim(p_tenant_full_name),''), 'Tenant'),
        'tenant'
      )
    ON CONFLICT (id) DO UPDATE SET
      full_name = COALESCE(NULLIF(btrim(EXCLUDED.full_name),''), public.profiles.full_name);

    UPDATE public.profiles
       SET phone = COALESCE(NULLIF(btrim(p_tenant_phone),''), phone),
           cpr_number = COALESCE(NULLIF(btrim(p_tenant_cpr),''), cpr_number)
     WHERE id = p_tenant_id;

    INSERT INTO public.tenants (id) VALUES (p_tenant_id) ON CONFLICT (id) DO NOTHING;
    INSERT INTO public.user_roles (user_id, role) VALUES (p_tenant_id, 'tenant')
      ON CONFLICT (user_id, role) DO NOTHING;

    IF p_lease_start IS NOT NULL AND p_lease_end IS NOT NULL AND p_monthly_rent IS NOT NULL THEN
      IF p_lease_end <= p_lease_start THEN
        RAISE EXCEPTION 'lease_end must be after lease_start';
      END IF;
      IF p_monthly_rent < 0 THEN
        RAISE EXCEPTION 'monthly_rent must be >= 0';
      END IF;

      SELECT id INTO v_lease_id FROM public.leases
       WHERE property_id = v_property_id
       ORDER BY created_at DESC LIMIT 1;

      IF v_lease_id IS NULL THEN
        INSERT INTO public.leases (
          property_id, tenant_id, start_date, end_date,
          monthly_rent, moj_registration_ref
        ) VALUES (
          v_property_id, p_tenant_id, p_lease_start, p_lease_end,
          p_monthly_rent, NULLIF(btrim(p_moj_ref),'')
        ) RETURNING id INTO v_lease_id;
      ELSE
        UPDATE public.leases
           SET tenant_id = p_tenant_id,
               start_date = p_lease_start,
               end_date = p_lease_end,
               monthly_rent = p_monthly_rent,
               moj_registration_ref = COALESCE(NULLIF(btrim(p_moj_ref),''), moj_registration_ref)
         WHERE id = v_lease_id;
      END IF;

      UPDATE public.properties
         SET is_leased = true,
             is_owner_occupied = false,
             is_vacant_and_seeking = false,
             status = 'occupied'::property_status,
             unit_mode = 'investment'
       WHERE id = v_property_id;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'property_id', v_property_id,
    'lease_id', v_lease_id
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.pm_import_unit_row(uuid, text, numeric, text, uuid, text, text, text, text, uuid, text, text, text, date, date, numeric, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.pm_import_unit_row(uuid, text, numeric, text, uuid, text, text, text, text, uuid, text, text, text, date, date, numeric, text) TO authenticated;
