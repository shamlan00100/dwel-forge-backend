
ALTER TABLE public.buildings
  ADD COLUMN IF NOT EXISTS capex_contribution_percent numeric(5,2) NOT NULL DEFAULT 0;

ALTER TABLE public.buildings
  ALTER COLUMN capex_contribution_per_sqm SET DEFAULT 0;

CREATE OR REPLACE FUNCTION public.pm_generate_service_charges(p_building_id uuid, p_period_start date)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_pm uuid;
  v_period_end date;
  v_due date;
  v_rate numeric(14,3);
  v_pct numeric(5,2);
  v_total numeric(14,3);
  v_capex numeric(14,3);
  v_opex numeric(14,3);
  v_opex_rate numeric(14,3);
  v_capex_rate numeric(14,3);
  v_created integer := 0;
  r record;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT public.has_role(v_user, 'building_manager') THEN RAISE EXCEPTION 'Only PMs can generate'; END IF;
  v_pm := public.current_pm_id();
  IF NOT EXISTS (SELECT 1 FROM public.buildings WHERE id = p_building_id AND pm_id = v_pm) THEN
    RAISE EXCEPTION 'Not your building';
  END IF;

  SELECT COALESCE(service_charge_rate_per_sqm, 0), COALESCE(capex_contribution_percent, 0)
    INTO v_rate, v_pct
    FROM public.buildings WHERE id = p_building_id;

  IF v_rate IS NULL OR v_rate = 0 THEN
    RAISE EXCEPTION 'Service charge rate not configured for this building';
  END IF;

  -- Split the single rate into per-sqm-per-month opex/capex components for traceability
  v_capex_rate := round(v_rate * v_pct / 100.0, 3);
  v_opex_rate  := round(v_rate - v_capex_rate, 3);

  v_period_end := (date_trunc('month', p_period_start) + interval '3 months' - interval '1 day')::date;
  v_due := v_period_end;

  FOR r IN
    SELECT p.id AS property_id, p.landlord_id, COALESCE(p.area_sqm, 0) AS area
    FROM public.properties p
    WHERE p.building_id = p_building_id
      AND p.landlord_id IS NOT NULL
      AND COALESCE(p.area_sqm, 0) > 0
      AND NOT EXISTS (
        SELECT 1 FROM public.service_charge_invoices sci
        WHERE sci.property_id = p.id AND sci.period_start = p_period_start
      )
  LOOP
    -- Quarterly billing = 3 months at the configured monthly rate
    v_total := round(r.area * v_rate * 3, 3);
    v_capex := round(v_total * v_pct / 100.0, 3);
    v_opex  := round(v_total - v_capex, 3);

    INSERT INTO public.service_charge_invoices (
      building_id, property_id, landlord_id,
      period_start, period_end, due_date,
      area_sqm, opex_rate, capex_rate,
      opex_amount, capex_amount, total_amount
    ) VALUES (
      p_building_id, r.property_id, r.landlord_id,
      p_period_start, v_period_end, v_due,
      r.area, v_opex_rate, v_capex_rate,
      v_opex, v_capex, v_total
    );
    v_created := v_created + 1;
  END LOOP;

  RETURN v_created;
END;
$function$;
