CREATE POLICY "properties_landlord_update"
  ON public.properties
  FOR UPDATE
  TO authenticated
  USING (landlord_id = auth.uid())
  WITH CHECK (landlord_id = auth.uid());