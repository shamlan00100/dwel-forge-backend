
-- 1. Drop the dangerous open SELECT policies
DROP POLICY IF EXISTS "Authenticated can look up properties by unit key" ON public.properties;
DROP POLICY IF EXISTS "Authenticated can look up buildings by code" ON public.buildings;

-- 2. Add scoped landlord/tenant SELECT on buildings
CREATE POLICY "buildings_landlord_select"
ON public.buildings FOR SELECT TO authenticated
USING (
  EXISTS (SELECT 1 FROM public.properties p WHERE p.building_id = buildings.id AND p.landlord_id = auth.uid())
);

CREATE POLICY "buildings_tenant_select"
ON public.buildings FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.leases l
    JOIN public.properties p ON p.id = l.property_id
    WHERE p.building_id = buildings.id AND l.tenant_id = auth.uid()
  )
);

-- 3. Fix landlord_add_unit to set unit_mode from p_mode
CREATE OR REPLACE FUNCTION public.landlord_add_unit(p_building_id uuid, p_unit_number text, p_mode text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_property_id uuid;
  v_owner bool := false;
  v_leased bool := false;
  v_vacant bool := false;
  v_status text := 'vacant';
  v_unit_mode text := 'residential';
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF p_building_id IS NULL THEN RAISE EXCEPTION 'Building is required'; END IF;
  IF p_unit_number IS NULL OR btrim(p_unit_number) = '' THEN RAISE EXCEPTION 'Unit number is required'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.buildings WHERE id = p_building_id) THEN
    RAISE EXCEPTION 'Building not found';
  END IF;

  INSERT INTO public.landlords (id) VALUES (v_user) ON CONFLICT (id) DO NOTHING;

  IF p_mode = 'owner' THEN
    v_owner := true; v_status := 'occupied'; v_unit_mode := 'residential';
  ELSIF p_mode = 'leased' THEN
    v_leased := true; v_status := 'occupied'; v_unit_mode := 'investment';
  ELSE
    v_vacant := true; v_status := 'vacant'; v_unit_mode := 'residential';
  END IF;

  INSERT INTO public.properties (
    building_id, unit_number, landlord_id, status,
    is_leased, is_owner_occupied, is_vacant_and_seeking, unit_mode
  ) VALUES (
    p_building_id, btrim(p_unit_number), v_user, v_status::property_status,
    v_leased, v_owner, v_vacant, v_unit_mode
  )
  RETURNING id INTO v_property_id;

  RETURN v_property_id;
END;
$function$;

-- 4. Fix landlord_set_unit_mode to update unit_mode too
CREATE OR REPLACE FUNCTION public.landlord_set_unit_mode(p_property_id uuid, p_mode text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_owner bool := false;
  v_leased bool := false;
  v_vacant bool := false;
  v_status property_status := 'vacant';
  v_unit_mode text := 'residential';
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.properties WHERE id = p_property_id AND landlord_id = v_user) THEN
    RAISE EXCEPTION 'Not your unit';
  END IF;

  IF p_mode = 'owner' THEN
    v_owner := true; v_status := 'occupied'; v_unit_mode := 'residential';
  ELSIF p_mode = 'leased' THEN
    v_leased := true; v_status := 'occupied'; v_unit_mode := 'investment';
  ELSIF p_mode = 'vacant' THEN
    v_vacant := true; v_status := 'vacant'; v_unit_mode := 'residential';
  ELSE
    RAISE EXCEPTION 'Invalid mode';
  END IF;

  UPDATE public.properties
     SET is_owner_occupied = v_owner,
         is_leased = v_leased,
         is_vacant_and_seeking = v_vacant,
         status = v_status,
         unit_mode = v_unit_mode
   WHERE id = p_property_id;
END;
$function$;

-- 5. Backfill: any currently-leased unit should be investment
UPDATE public.properties
   SET unit_mode = 'investment'
 WHERE is_leased = true AND is_owner_occupied = false AND unit_mode <> 'investment';
