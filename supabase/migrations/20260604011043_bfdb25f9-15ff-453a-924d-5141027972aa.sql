CREATE OR REPLACE FUNCTION public.landlord_set_unit_mode(p_property_id uuid, p_mode text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_owner bool := false;
  v_leased bool := false;
  v_vacant bool := false;
  v_status property_status := 'vacant';
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.properties WHERE id = p_property_id AND landlord_id = v_user) THEN
    RAISE EXCEPTION 'Not your unit';
  END IF;

  IF p_mode = 'owner' THEN
    v_owner := true; v_status := 'occupied';
  ELSIF p_mode = 'leased' THEN
    v_leased := true; v_status := 'occupied';
  ELSIF p_mode = 'vacant' THEN
    v_vacant := true; v_status := 'vacant';
  ELSE
    RAISE EXCEPTION 'Invalid mode';
  END IF;

  UPDATE public.properties
     SET is_owner_occupied = v_owner,
         is_leased = v_leased,
         is_vacant_and_seeking = v_vacant,
         status = v_status
   WHERE id = p_property_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.landlord_set_unit_mode(uuid, text) TO authenticated;