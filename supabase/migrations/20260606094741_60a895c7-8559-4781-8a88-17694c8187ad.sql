
CREATE OR REPLACE FUNCTION public.is_board_member_of_building(p_building uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.oa_board_members
    WHERE building_id = p_building AND profile_id = auth.uid()
  )
$$;

DROP POLICY IF EXISTS oa_same_building_select ON public.oa_board_members;

CREATE POLICY oa_same_building_select ON public.oa_board_members
FOR SELECT TO authenticated
USING (public.is_board_member_of_building(building_id));
