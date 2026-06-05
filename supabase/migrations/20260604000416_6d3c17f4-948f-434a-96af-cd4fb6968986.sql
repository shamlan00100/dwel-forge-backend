
CREATE OR REPLACE FUNCTION public.landlord_add_unit(
  p_building_id uuid,
  p_unit_number text,
  p_mode text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_property_id uuid;
  v_owner bool := false;
  v_leased bool := false;
  v_vacant bool := false;
  v_status text := 'vacant';
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF p_building_id IS NULL THEN RAISE EXCEPTION 'Building is required'; END IF;
  IF p_unit_number IS NULL OR btrim(p_unit_number) = '' THEN RAISE EXCEPTION 'Unit number is required'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.buildings WHERE id = p_building_id) THEN
    RAISE EXCEPTION 'Building not found';
  END IF;

  INSERT INTO public.landlords (id) VALUES (v_user) ON CONFLICT (id) DO NOTHING;

  IF p_mode = 'owner' THEN
    v_owner := true; v_status := 'occupied';
  ELSIF p_mode = 'leased' THEN
    v_leased := true; v_status := 'occupied';
  ELSE
    v_vacant := true; v_status := 'vacant';
  END IF;

  INSERT INTO public.properties (
    building_id, unit_number, landlord_id, status,
    is_leased, is_owner_occupied, is_vacant_and_seeking
  ) VALUES (
    p_building_id, btrim(p_unit_number), v_user, v_status::property_status,
    v_leased, v_owner, v_vacant
  )
  RETURNING id INTO v_property_id;

  RETURN v_property_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.landlord_add_unit(uuid, text, text) TO authenticated;
