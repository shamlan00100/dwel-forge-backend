
ALTER TABLE public.leases ADD COLUMN IF NOT EXISTS document_path text;

CREATE OR REPLACE FUNCTION public.landlord_upsert_lease(
  p_property_id uuid,
  p_start_date date,
  p_end_date date,
  p_monthly_rent numeric,
  p_moj_ref text,
  p_document_path text
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_lease_id uuid;
  v_tenant uuid;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.properties WHERE id = p_property_id AND landlord_id = v_user) THEN
    RAISE EXCEPTION 'Not your unit';
  END IF;
  IF p_end_date <= p_start_date THEN RAISE EXCEPTION 'End date must be after start date'; END IF;
  IF p_monthly_rent IS NULL OR p_monthly_rent < 0 THEN RAISE EXCEPTION 'Invalid rent'; END IF;

  SELECT id, tenant_id INTO v_lease_id, v_tenant
    FROM public.leases WHERE property_id = p_property_id
    ORDER BY created_at DESC LIMIT 1;

  IF v_lease_id IS NULL THEN
    -- Create a placeholder tenant row keyed to landlord until a tenant claims the unit key.
    INSERT INTO public.tenants (id) VALUES (v_user) ON CONFLICT (id) DO NOTHING;
    INSERT INTO public.leases (property_id, tenant_id, start_date, end_date, monthly_rent, moj_registration_ref, document_path)
    VALUES (p_property_id, v_user, p_start_date, p_end_date, p_monthly_rent, NULLIF(btrim(p_moj_ref),''), NULLIF(p_document_path,''))
    RETURNING id INTO v_lease_id;
  ELSE
    UPDATE public.leases
       SET start_date = p_start_date,
           end_date = p_end_date,
           monthly_rent = p_monthly_rent,
           moj_registration_ref = COALESCE(NULLIF(btrim(p_moj_ref),''), moj_registration_ref),
           document_path = COALESCE(NULLIF(p_document_path,''), document_path)
     WHERE id = v_lease_id;
  END IF;

  UPDATE public.properties
     SET is_leased = true, is_owner_occupied = false, is_vacant_and_seeking = false, status = 'occupied'
   WHERE id = p_property_id;

  RETURN v_lease_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.landlord_upsert_lease(uuid, date, date, numeric, text, text) TO authenticated;
