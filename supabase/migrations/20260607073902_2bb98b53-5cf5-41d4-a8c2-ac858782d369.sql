
CREATE TABLE public.unit_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL,
  building_id uuid NOT NULL,
  email text NOT NULL,
  full_name text,
  token text NOT NULL UNIQUE,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '30 days'),
  used_at timestamptz,
  used_by uuid
);
CREATE INDEX unit_invites_property_idx ON public.unit_invites(property_id);
CREATE INDEX unit_invites_email_idx ON public.unit_invites(lower(email));
CREATE INDEX unit_invites_building_idx ON public.unit_invites(building_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.unit_invites TO authenticated;
GRANT ALL ON public.unit_invites TO service_role;

ALTER TABLE public.unit_invites ENABLE ROW LEVEL SECURITY;

CREATE POLICY unit_invites_pm_all ON public.unit_invites
  FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'building_manager')
    AND building_id IN (SELECT id FROM public.buildings WHERE pm_id = public.current_pm_id())
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'building_manager')
    AND building_id IN (SELECT id FROM public.buildings WHERE pm_id = public.current_pm_id())
  );

CREATE POLICY unit_invites_invitee_select ON public.unit_invites
  FOR SELECT TO authenticated
  USING (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));

CREATE POLICY unit_invites_super_admin_all ON public.unit_invites
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

-- RPC: PM creates an invite for an unclaimed unit
CREATE OR REPLACE FUNCTION public.pm_invite_unit_owner(
  p_property_id uuid,
  p_email text,
  p_full_name text DEFAULT NULL,
  p_expires_days integer DEFAULT 30
) RETURNS TABLE (id uuid, token text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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

  SELECT p.id, p.building_id, p.landlord_id, b.pm_id
    INTO v_property
    FROM public.properties p
    JOIN public.buildings b ON b.id = p.building_id
   WHERE p.id = p_property_id;
  IF v_property.id IS NULL THEN RAISE EXCEPTION 'Unit not found'; END IF;
  IF v_property.pm_id <> public.current_pm_id() THEN
    RAISE EXCEPTION 'Not your building';
  END IF;
  IF v_property.landlord_id IS NOT NULL THEN
    RAISE EXCEPTION 'Unit already has an owner';
  END IF;

  -- Revoke any prior unused invite for this unit (one active invite per unit)
  DELETE FROM public.unit_invites
   WHERE property_id = p_property_id AND used_at IS NULL;

  v_token := replace(replace(encode(gen_random_bytes(24), 'base64'), '/', '_'), '+', '-');
  v_token := rtrim(v_token, '=');

  INSERT INTO public.unit_invites (
    property_id, building_id, email, full_name, token, created_by, expires_at
  ) VALUES (
    p_property_id, v_property.building_id, lower(btrim(p_email)), NULLIF(btrim(p_full_name), ''),
    v_token, v_user, now() + (COALESCE(p_expires_days, 30) || ' days')::interval
  ) RETURNING unit_invites.id INTO v_id;

  RETURN QUERY SELECT v_id, v_token;
END;
$$;

-- RPC: Owner accepts an invite by token; binds unit and grants landlord role
CREATE OR REPLACE FUNCTION public.accept_unit_invite(p_token text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_invite record;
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

  INSERT INTO public.landlords (id) VALUES (v_user) ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.user_roles (user_id, role) VALUES (v_user, 'landlord')
    ON CONFLICT (user_id, role) DO NOTHING;
  UPDATE public.profiles SET role = 'landlord' WHERE id = v_user;

  UPDATE public.properties
     SET landlord_id = v_user
   WHERE id = v_invite.property_id
     AND landlord_id IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Unit is no longer available';
  END IF;

  UPDATE public.unit_invites
     SET used_at = now(), used_by = v_user
   WHERE id = v_invite.id;

  RETURN v_invite.property_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.pm_invite_unit_owner(uuid, text, text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_unit_invite(text) TO authenticated;
