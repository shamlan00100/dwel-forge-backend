
CREATE TABLE public.assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  building_id uuid NOT NULL,
  capex_project_id uuid,
  name text NOT NULL,
  category text,
  status text NOT NULL DEFAULT 'active',
  install_date date,
  useful_life_years integer,
  warranty_until date,
  vendor_name text,
  serial_number text,
  location text,
  cost numeric,
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.assets TO authenticated;
GRANT ALL ON public.assets TO service_role;

ALTER TABLE public.assets ENABLE ROW LEVEL SECURITY;

CREATE POLICY assets_pm_all ON public.assets
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'building_manager'::app_role)
    AND building_id IN (SELECT id FROM buildings WHERE pm_id = current_pm_id()))
  WITH CHECK (has_role(auth.uid(), 'building_manager'::app_role)
    AND building_id IN (SELECT id FROM buildings WHERE pm_id = current_pm_id()));

CREATE POLICY assets_landlord_select ON public.assets
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM properties p
    WHERE p.building_id = assets.building_id AND p.landlord_id = auth.uid()));

CREATE POLICY assets_super_admin_all ON public.assets
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));

CREATE INDEX idx_assets_building ON public.assets(building_id);
CREATE INDEX idx_assets_capex ON public.assets(capex_project_id);

CREATE TABLE public.asset_cost_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id uuid NOT NULL REFERENCES public.assets(id) ON DELETE CASCADE,
  capex_project_id uuid,
  amount numeric NOT NULL DEFAULT 0,
  description text,
  source text NOT NULL DEFAULT 'invoice',
  incurred_on date NOT NULL DEFAULT CURRENT_DATE,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.asset_cost_history TO authenticated;
GRANT ALL ON public.asset_cost_history TO service_role;

ALTER TABLE public.asset_cost_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY ach_pm_all ON public.asset_cost_history
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'building_manager'::app_role)
    AND asset_id IN (SELECT a.id FROM assets a JOIN buildings b ON b.id = a.building_id WHERE b.pm_id = current_pm_id()))
  WITH CHECK (has_role(auth.uid(), 'building_manager'::app_role)
    AND asset_id IN (SELECT a.id FROM assets a JOIN buildings b ON b.id = a.building_id WHERE b.pm_id = current_pm_id()));

CREATE POLICY ach_landlord_select ON public.asset_cost_history
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM assets a JOIN properties p ON p.building_id = a.building_id
    WHERE a.id = asset_cost_history.asset_id AND p.landlord_id = auth.uid()));

CREATE POLICY ach_super_admin_all ON public.asset_cost_history
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));

CREATE OR REPLACE FUNCTION public.assets_set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE TRIGGER assets_updated_at BEFORE UPDATE ON public.assets
  FOR EACH ROW EXECUTE FUNCTION public.assets_set_updated_at();
