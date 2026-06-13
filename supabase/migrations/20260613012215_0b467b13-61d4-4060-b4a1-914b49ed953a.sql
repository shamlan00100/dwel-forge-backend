
-- ============================================================
-- PART A: Rent status precedence (submitted ≠ overdue/arrears)
-- ============================================================

-- 1) Receipt → invoice status sync trigger
CREATE OR REPLACE FUNCTION public.trg_receipt_sync_invoice_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cur public.invoice_status;
BEGIN
  IF TG_OP = 'INSERT' THEN
    -- A pending receipt means a payment claim is awaiting landlord review.
    SELECT status INTO v_cur FROM public.invoices WHERE id = NEW.invoice_id;
    IF v_cur IN ('pending','overdue') THEN
      UPDATE public.invoices SET status = 'submitted' WHERE id = NEW.invoice_id;
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.verified_status IS DISTINCT FROM OLD.verified_status THEN
    IF NEW.verified_status = 'approved' THEN
      UPDATE public.invoices SET status = 'paid' WHERE id = NEW.invoice_id;
    ELSIF NEW.verified_status = 'rejected' THEN
      -- Back to pending; the next overdue sweep will flip to overdue if past due.
      UPDATE public.invoices SET status = 'pending' WHERE id = NEW.invoice_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_receipt_sync_invoice_status ON public.receipt_uploads;
CREATE TRIGGER trg_receipt_sync_invoice_status
  AFTER INSERT OR UPDATE OF verified_status ON public.receipt_uploads
  FOR EACH ROW EXECUTE FUNCTION public.trg_receipt_sync_invoice_status();

-- ============================================================
-- PART B: Service charge generation
-- ============================================================

-- 2) New default for capex %
ALTER TABLE public.buildings ALTER COLUMN capex_contribution_percent SET DEFAULT 20;

-- 3) Allow ownerless service charge invoices + flag billing target
ALTER TABLE public.service_charge_invoices
  ALTER COLUMN landlord_id DROP NOT NULL;

ALTER TABLE public.service_charge_invoices
  ADD COLUMN IF NOT EXISTS billed_to text NOT NULL DEFAULT 'owner'
    CHECK (billed_to IN ('owner','unassigned'));

-- 4) Opening-balance flag + one-per-property guard
ALTER TABLE public.service_charge_invoices
  ADD COLUMN IF NOT EXISTS is_opening_balance boolean NOT NULL DEFAULT false;

ALTER TABLE public.service_charge_invoices
  ADD COLUMN IF NOT EXISTS note text;

CREATE UNIQUE INDEX IF NOT EXISTS uniq_opening_balance_per_property
  ON public.service_charge_invoices(property_id)
  WHERE is_opening_balance;

-- 5) Rewrite generator: capex is a split, generate for every unit with area
CREATE OR REPLACE FUNCTION public.pm_generate_service_charges(p_building_id uuid, p_period_start date)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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
  v_months int := 3;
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

  v_capex_rate := round(v_rate * v_pct / 100.0, 3);
  v_opex_rate  := round(v_rate - v_capex_rate, 3);

  v_period_end := (date_trunc('month', p_period_start) + interval '3 months' - interval '1 day')::date;
  v_due := v_period_end;

  FOR r IN
    SELECT p.id AS property_id, p.landlord_id, COALESCE(p.area_sqm, 0) AS area
    FROM public.properties p
    WHERE p.building_id = p_building_id
      AND COALESCE(p.area_sqm, 0) > 0
      AND NOT EXISTS (
        SELECT 1 FROM public.service_charge_invoices sci
        WHERE sci.property_id = p.id
          AND sci.period_start = p_period_start
          AND COALESCE(sci.is_opening_balance, false) = false
      )
  LOOP
    -- Capex is a SPLIT of the total, not an addition.
    v_total := round(r.area * v_rate * v_months, 3);
    v_capex := round(v_total * v_pct / 100.0, 3);
    v_opex  := v_total - v_capex;   -- remainder keeps opex+capex = total

    INSERT INTO public.service_charge_invoices (
      building_id, property_id, landlord_id,
      period_start, period_end, due_date,
      area_sqm, opex_rate, capex_rate,
      opex_amount, capex_amount, total_amount,
      billed_to
    ) VALUES (
      p_building_id, r.property_id, r.landlord_id,
      p_period_start, v_period_end, v_due,
      r.area, v_opex_rate, v_capex_rate,
      v_opex, v_capex, v_total,
      CASE WHEN r.landlord_id IS NULL THEN 'unassigned' ELSE 'owner' END
    );
    v_created := v_created + 1;
  END LOOP;

  RETURN v_created;
END;
$$;

-- 6) Backfill: recompute split on PENDING invoices only (never touch submitted/paid)
WITH params AS (
  SELECT sci.id,
         sci.total_amount,
         ROUND(sci.total_amount * COALESCE(b.capex_contribution_percent, 0) / 100.0, 3) AS new_capex
  FROM public.service_charge_invoices sci
  JOIN public.buildings b ON b.id = sci.building_id
  WHERE sci.status = 'pending'
    AND COALESCE(sci.is_opening_balance, false) = false
)
UPDATE public.service_charge_invoices sci
   SET capex_amount = p.new_capex,
       opex_amount  = sci.total_amount - p.new_capex
  FROM params p
 WHERE sci.id = p.id
   AND (sci.opex_amount + sci.capex_amount) <> sci.total_amount;

-- ============================================================
-- PART A continued: owner_voting_status — submitted ≠ arrears
-- ============================================================

CREATE OR REPLACE VIEW public.owner_voting_status AS
  SELECT building_id,
         landlord_id,
         count(*)::integer AS units_count,
         COALESCE(sum(area_sqm), 0::numeric) AS total_area_sqm,
         (EXISTS (
           SELECT 1
           FROM public.service_charge_invoices sci
           WHERE sci.landlord_id = p.landlord_id
             AND sci.building_id = p.building_id
             AND sci.status NOT IN ('paid','submitted')
             AND sci.due_date < now()
         )) AS has_arrears
  FROM public.properties p
  WHERE landlord_id IS NOT NULL
  GROUP BY building_id, landlord_id;

GRANT SELECT ON public.owner_voting_status TO authenticated;

-- ============================================================
-- PART C: Opening balance RPC
-- ============================================================

CREATE OR REPLACE FUNCTION public.pm_set_opening_balance(p_property uuid, p_amount numeric)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_prop record;
  v_today date := current_date;
  v_existing record;
  v_id uuid;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  IF p_amount IS NULL THEN
    RAISE EXCEPTION 'Amount is required';
  END IF;
  IF p_amount < 0 THEN
    RAISE EXCEPTION 'credits not yet supported';
  END IF;

  SELECT p.id, p.building_id, p.landlord_id
    INTO v_prop
    FROM public.properties p
    WHERE p.id = p_property;
  IF v_prop.id IS NULL THEN RAISE EXCEPTION 'Unit not found'; END IF;

  IF NOT (public.has_role(v_user, 'super_admin')
       OR (public.has_role(v_user, 'building_manager') AND public.is_pm_of_building(v_prop.building_id))) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  SELECT * INTO v_existing
    FROM public.service_charge_invoices
    WHERE property_id = p_property AND is_opening_balance = true
    LIMIT 1;

  IF v_existing.id IS NOT NULL THEN
    IF v_existing.status <> 'pending' THEN
      RAISE EXCEPTION 'Opening balance already % — cannot edit', v_existing.status;
    END IF;
    UPDATE public.service_charge_invoices
       SET total_amount = round(p_amount, 3),
           opex_amount  = round(p_amount, 3),
           capex_amount = 0,
           landlord_id  = v_prop.landlord_id,
           billed_to    = CASE WHEN v_prop.landlord_id IS NULL THEN 'unassigned' ELSE 'owner' END
     WHERE id = v_existing.id;
    RETURN v_existing.id;
  END IF;

  INSERT INTO public.service_charge_invoices (
    building_id, property_id, landlord_id,
    period_start, period_end, due_date,
    area_sqm, opex_rate, capex_rate,
    opex_amount, capex_amount, total_amount,
    status, billed_to, is_opening_balance, note
  ) VALUES (
    v_prop.building_id, p_property, v_prop.landlord_id,
    v_today, v_today, v_today,
    0, 0, 0,
    round(p_amount, 3), 0, round(p_amount, 3),
    'pending',
    CASE WHEN v_prop.landlord_id IS NULL THEN 'unassigned' ELSE 'owner' END,
    true,
    'Opening balance — carried forward at onboarding'
  ) RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;
