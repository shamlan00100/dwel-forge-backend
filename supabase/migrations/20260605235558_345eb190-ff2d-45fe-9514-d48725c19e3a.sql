ALTER TABLE public.service_charge_invoices
  ADD CONSTRAINT service_charge_invoices_property_id_fkey
    FOREIGN KEY (property_id) REFERENCES public.properties(id) ON DELETE CASCADE,
  ADD CONSTRAINT service_charge_invoices_building_id_fkey
    FOREIGN KEY (building_id) REFERENCES public.buildings(id) ON DELETE CASCADE,
  ADD CONSTRAINT service_charge_invoices_landlord_id_fkey
    FOREIGN KEY (landlord_id) REFERENCES public.landlords(id) ON DELETE CASCADE;