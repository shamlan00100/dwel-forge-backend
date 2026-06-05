GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.current_pm_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.bm_can_see_profile(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.bm_can_see_property(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_tenant_of_property(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_landlord_of_lease(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.tenant_claim_unit(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.landlord_link_building(text) TO authenticated;