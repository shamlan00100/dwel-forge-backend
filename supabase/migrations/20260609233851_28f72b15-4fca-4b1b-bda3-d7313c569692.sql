CREATE POLICY tickets_landlord_update ON public.maintenance_tickets
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.properties p WHERE p.id = maintenance_tickets.property_id AND p.landlord_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.properties p WHERE p.id = maintenance_tickets.property_id AND p.landlord_id = auth.uid()));