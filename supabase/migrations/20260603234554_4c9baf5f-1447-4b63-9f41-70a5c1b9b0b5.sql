CREATE OR REPLACE FUNCTION public.pm_bootstrap_company(p_name text, p_cr_number text, p_contact_email text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_pm_id uuid;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  IF NOT public.has_role(v_user, 'building_manager') THEN
    RAISE EXCEPTION 'Only building managers can bootstrap a PM company';
  END IF;

  SELECT pm_id INTO v_pm_id FROM public.building_manager_pm WHERE profile_id = v_user LIMIT 1;
  IF v_pm_id IS NOT NULL THEN
    RETURN v_pm_id;
  END IF;

  IF p_name IS NULL OR btrim(p_name) = '' OR p_cr_number IS NULL OR btrim(p_cr_number) = '' OR p_contact_email IS NULL OR btrim(p_contact_email) = '' THEN
    RAISE EXCEPTION 'Company name, CR number, and contact email are required';
  END IF;

  INSERT INTO public.pm_companies (name, cr_number, contact_email, gateway_keys)
  VALUES (btrim(p_name), btrim(p_cr_number), btrim(p_contact_email), '{}'::jsonb)
  RETURNING id INTO v_pm_id;

  INSERT INTO public.building_manager_pm (profile_id, pm_id) VALUES (v_user, v_pm_id);

  RETURN v_pm_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.pm_bootstrap_company(text, text, text) TO authenticated;