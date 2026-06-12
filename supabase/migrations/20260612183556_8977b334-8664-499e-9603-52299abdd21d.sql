
ALTER TABLE public.properties
  ADD COLUMN IF NOT EXISTS landlord_claimed_at timestamptz;

ALTER TABLE public.leases
  ADD COLUMN IF NOT EXISTS tenant_claimed_at timestamptz;

-- Backfill: existing rows that have a landlord/tenant before this feature
-- existed are assumed claimed (they were created the old way, where
-- assignment == acceptance).
UPDATE public.properties
   SET landlord_claimed_at = COALESCE(landlord_claimed_at, now())
 WHERE landlord_id IS NOT NULL AND landlord_claimed_at IS NULL;

UPDATE public.leases
   SET tenant_claimed_at = COALESCE(tenant_claimed_at, now())
 WHERE tenant_id IS NOT NULL AND tenant_claimed_at IS NULL;

-- accept_unit_invite: stamp claimed_at on actual acceptance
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
       SET landlord_id = v_user,
           landlord_claimed_at = now()
     WHERE id = v_invite.property_id
       AND (landlord_id IS NULL OR landlord_id = v_user);
    IF NOT FOUND THEN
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
    INSERT INTO public.tenants (id) VALUES (v_user) ON CONFLICT (id) DO NOTHING;
    INSERT INTO public.user_roles (user_id, role) VALUES (v_user, 'tenant')
      ON CONFLICT (user_id, role) DO NOTHING;
    UPDATE public.profiles SET role = 'tenant' WHERE id = v_user
      AND role NOT IN ('landlord','building_manager','super_admin');

    SELECT id, tenant_id INTO v_lease_id, v_old_tenant
      FROM public.leases
     WHERE property_id = v_invite.property_id
     ORDER BY created_at DESC LIMIT 1;

    IF v_lease_id IS NOT NULL THEN
      UPDATE public.leases
         SET tenant_id = v_user,
             tenant_claimed_at = now()
       WHERE id = v_lease_id;
    ELSE
      INSERT INTO public.leases (property_id, tenant_id, start_date, end_date, monthly_rent, tenant_claimed_at)
      VALUES (v_invite.property_id, v_user, current_date, current_date + interval '1 year', 0, now())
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
       SET landlord_id = p_user_id,
           landlord_claimed_at = now()
     WHERE id = v_invite.property_id
       AND (landlord_id IS NULL OR landlord_id = p_user_id);
    IF NOT FOUND THEN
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
      UPDATE public.leases
         SET tenant_id = p_user_id,
             tenant_claimed_at = now()
       WHERE id = v_lease_id;
    ELSE
      INSERT INTO public.leases (property_id, tenant_id, start_date, end_date, monthly_rent, tenant_claimed_at)
      VALUES (v_invite.property_id, p_user_id, current_date, current_date + interval '1 year', 0, now())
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
