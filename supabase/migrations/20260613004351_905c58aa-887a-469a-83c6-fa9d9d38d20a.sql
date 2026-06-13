
-- 1. Schema additions
ALTER TABLE public.invoices
  ADD COLUMN IF NOT EXISTS period_start date,
  ADD COLUMN IF NOT EXISTS note text;

-- Idempotency: one rent invoice per lease per period
CREATE UNIQUE INDEX IF NOT EXISTS uniq_rent_invoice_lease_period
  ON public.invoices (lease_id, period_start)
  WHERE type = 'rent' AND period_start IS NOT NULL;

-- 2. Helper: generate a 12-char reference code for rent
CREATE OR REPLACE FUNCTION public._rent_ref_code()
RETURNS text
LANGUAGE sql
VOLATILE
AS $$
  SELECT 'RNT' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 9));
$$;

-- 3. Generate current-month rent invoices for all active leases
--    p_property = NULL -> all properties caller has access to
CREATE OR REPLACE FUNCTION public.generate_rent_invoices(p_property uuid DEFAULT NULL)
RETURNS TABLE(created int, skipped int)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today date := current_date;
  v_period_start date := date_trunc('month', v_today)::date;
  v_period_end date := (date_trunc('month', v_today) + interval '1 month - 1 day')::date;
  v_caller uuid := auth.uid();
  v_is_admin boolean := has_role(v_caller, 'super_admin'::app_role);
  v_is_pm boolean := has_role(v_caller, 'building_manager'::app_role);
  v_created int := 0;
  v_skipped int := 0;
  r record;
  v_due date;
  v_anchor_day int;
  v_last_day int;
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  FOR r IN
    SELECT l.id AS lease_id, l.monthly_rent, l.start_date, l.tenant_id,
           p.id AS property_id, p.landlord_id, p.building_id
    FROM leases l
    JOIN properties p ON p.id = l.property_id
    WHERE l.monthly_rent > 0
      AND l.tenant_id IS NOT NULL
      AND l.start_date <= v_today
      AND l.end_date >= v_today
      AND (p_property IS NULL OR p.id = p_property)
      AND (
        v_is_admin
        OR (p.landlord_id IS NOT NULL AND p.landlord_id = v_caller)
        OR (v_is_pm AND EXISTS (
          SELECT 1 FROM buildings b WHERE b.id = p.building_id AND b.pm_id = current_pm_id()
        ))
      )
  LOOP
    -- Anchor day-of-month from lease start, clamped to month length
    v_anchor_day := EXTRACT(DAY FROM r.start_date)::int;
    v_last_day := EXTRACT(DAY FROM v_period_end)::int;
    IF v_anchor_day > v_last_day THEN
      v_anchor_day := v_last_day;
    END IF;
    v_due := (date_trunc('month', v_today) + make_interval(days => v_anchor_day - 1))::date;

    BEGIN
      INSERT INTO public.invoices (lease_id, type, amount, vat_amount, due_date, status, reference_code, period_start)
      VALUES (r.lease_id, 'rent', r.monthly_rent, 0, v_due, 'pending', _rent_ref_code(), v_period_start);
      v_created := v_created + 1;
    EXCEPTION WHEN unique_violation THEN
      v_skipped := v_skipped + 1;
    END;
  END LOOP;

  RETURN QUERY SELECT v_created, v_skipped;
END;
$$;

REVOKE ALL ON FUNCTION public.generate_rent_invoices(uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.generate_rent_invoices(uuid) TO authenticated, service_role;

-- 4. One-off / ad-hoc rent invoice
CREATE OR REPLACE FUNCTION public.create_adhoc_rent_invoice(
  p_lease uuid,
  p_amount numeric,
  p_due date,
  p_note text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_landlord uuid;
  v_building uuid;
  v_id uuid;
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Amount must be positive';
  END IF;
  IF p_due IS NULL THEN
    RAISE EXCEPTION 'Due date required';
  END IF;

  SELECT p.landlord_id, p.building_id INTO v_landlord, v_building
  FROM leases l JOIN properties p ON p.id = l.property_id
  WHERE l.id = p_lease;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Lease not found';
  END IF;

  IF NOT (
    has_role(v_caller, 'super_admin'::app_role)
    OR (v_landlord IS NOT NULL AND v_landlord = v_caller)
    OR (has_role(v_caller, 'building_manager'::app_role)
        AND EXISTS (SELECT 1 FROM buildings b WHERE b.id = v_building AND b.pm_id = current_pm_id()))
  ) THEN
    RAISE EXCEPTION 'Not authorized to invoice this lease';
  END IF;

  INSERT INTO public.invoices (lease_id, type, amount, vat_amount, due_date, status, reference_code, note)
  VALUES (p_lease, 'rent', p_amount, 0, p_due, 'pending', _rent_ref_code(), nullif(trim(coalesce(p_note,'')), ''))
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_adhoc_rent_invoice(uuid, numeric, date, text) FROM public;
GRANT EXECUTE ON FUNCTION public.create_adhoc_rent_invoice(uuid, numeric, date, text) TO authenticated, service_role;

-- 5. Overdue marker (idempotent)
CREATE OR REPLACE FUNCTION public.mark_overdue_invoices()
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_n int;
BEGIN
  UPDATE public.invoices
    SET status = 'overdue'
    WHERE status = 'pending' AND due_date < current_date;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_overdue_invoices() FROM public;
GRANT EXECUTE ON FUNCTION public.mark_overdue_invoices() TO authenticated, service_role;
