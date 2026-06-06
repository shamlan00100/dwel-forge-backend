
CREATE OR REPLACE FUNCTION public.list_building_co_owners(p_building uuid)
RETURNS TABLE(profile_id uuid, full_name text, units text)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    p.landlord_id AS profile_id,
    COALESCE(pr.full_name, 'Owner') AS full_name,
    string_agg(p.unit_number, ', ' ORDER BY p.unit_number) AS units
  FROM public.properties p
  LEFT JOIN public.profiles pr ON pr.id = p.landlord_id
  WHERE p.building_id = p_building
    AND p.landlord_id IS NOT NULL
    AND p.landlord_id <> auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.properties me
      WHERE me.building_id = p_building AND me.landlord_id = auth.uid()
    )
  GROUP BY p.landlord_id, pr.full_name;
$$;

GRANT EXECUTE ON FUNCTION public.list_building_co_owners(uuid) TO authenticated;
