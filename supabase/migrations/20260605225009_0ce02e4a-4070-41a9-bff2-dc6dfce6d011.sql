
-- 1. Schema additions to existing tables
ALTER TABLE public.properties
  ADD COLUMN IF NOT EXISTS area_sqm numeric(10,2);

ALTER TABLE public.buildings
  ADD COLUMN IF NOT EXISTS service_charge_rate_per_sqm numeric(14,3) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS capex_contribution_per_sqm  numeric(14,3) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS billing_frequency text NOT NULL DEFAULT 'quarterly',
  ADD COLUMN IF NOT EXISTS reserve_fund_balance numeric(14,3) NOT NULL DEFAULT 0;

-- 2. service_charge_invoices
CREATE TABLE IF NOT EXISTS public.service_charge_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  building_id uuid NOT NULL,
  property_id uuid NOT NULL,
  landlord_id uuid NOT NULL,
  period_start date NOT NULL,
  period_end date NOT NULL,
  area_sqm numeric(10,2) NOT NULL,
  opex_rate numeric(14,3) NOT NULL,
  capex_rate numeric(14,3) NOT NULL,
  opex_amount numeric(14,3) NOT NULL,
  capex_amount numeric(14,3) NOT NULL,
  total_amount numeric(14,3) NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  due_date date NOT NULL,
  paid_at timestamptz,
  paid_via text,
  receipt_path text,
  verified_at timestamptz,
  verified_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (property_id, period_start)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.service_charge_invoices TO authenticated;
GRANT ALL ON public.service_charge_invoices TO service_role;
ALTER TABLE public.service_charge_invoices ENABLE ROW LEVEL SECURITY;

CREATE POLICY sci_super_admin_all ON public.service_charge_invoices FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'::public.app_role));
CREATE POLICY sci_pm_all ON public.service_charge_invoices FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'building_manager'::public.app_role) AND building_id IN (SELECT id FROM public.buildings WHERE pm_id = public.current_pm_id()))
  WITH CHECK (public.has_role(auth.uid(), 'building_manager'::public.app_role) AND building_id IN (SELECT id FROM public.buildings WHERE pm_id = public.current_pm_id()));
CREATE POLICY sci_landlord_select ON public.service_charge_invoices FOR SELECT TO authenticated
  USING (landlord_id = auth.uid());
CREATE POLICY sci_landlord_update_pay ON public.service_charge_invoices FOR UPDATE TO authenticated
  USING (landlord_id = auth.uid())
  WITH CHECK (landlord_id = auth.uid());

CREATE TRIGGER sci_touch_updated BEFORE UPDATE ON public.service_charge_invoices
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- 3. operating_expenses
CREATE TABLE IF NOT EXISTS public.operating_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  building_id uuid NOT NULL,
  category text NOT NULL,
  vendor_name text NOT NULL,
  vendor_id uuid,
  description text,
  amount numeric(14,3) NOT NULL,
  expense_date date NOT NULL,
  invoice_no text,
  invoice_path text,
  is_recurring boolean NOT NULL DEFAULT false,
  recurrence_months integer,
  next_due_date date,
  funded_from text NOT NULL DEFAULT 'operating',
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.operating_expenses TO authenticated;
GRANT ALL ON public.operating_expenses TO service_role;
ALTER TABLE public.operating_expenses ENABLE ROW LEVEL SECURITY;

CREATE POLICY opex_super_admin_all ON public.operating_expenses FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'::public.app_role));
CREATE POLICY opex_pm_all ON public.operating_expenses FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'building_manager'::public.app_role) AND building_id IN (SELECT id FROM public.buildings WHERE pm_id = public.current_pm_id()))
  WITH CHECK (public.has_role(auth.uid(), 'building_manager'::public.app_role) AND building_id IN (SELECT id FROM public.buildings WHERE pm_id = public.current_pm_id()));
CREATE POLICY opex_landlord_select ON public.operating_expenses FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.properties p WHERE p.building_id = operating_expenses.building_id AND p.landlord_id = auth.uid()));
CREATE POLICY opex_board_select ON public.operating_expenses FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.oa_board_members m WHERE m.building_id = operating_expenses.building_id AND m.profile_id = auth.uid()));

CREATE TRIGGER opex_touch_updated BEFORE UPDATE ON public.operating_expenses
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- 4. capex_payments
CREATE TABLE IF NOT EXISTS public.capex_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  capex_project_id uuid NOT NULL,
  amount numeric(14,3) NOT NULL,
  paid_on date NOT NULL,
  vendor_name text NOT NULL,
  invoice_no text,
  invoice_path text,
  notes text,
  funded_from text NOT NULL DEFAULT 'reserve',
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.capex_payments TO authenticated;
GRANT ALL ON public.capex_payments TO service_role;
ALTER TABLE public.capex_payments ENABLE ROW LEVEL SECURITY;

CREATE POLICY cxp_super_admin_all ON public.capex_payments FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'::public.app_role));
CREATE POLICY cxp_pm_all ON public.capex_payments FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'building_manager'::public.app_role)
    AND capex_project_id IN (
      SELECT cp.id FROM public.capex_projects cp
      JOIN public.buildings b ON b.id = cp.building_id
      WHERE b.pm_id = public.current_pm_id()
    )
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'building_manager'::public.app_role)
    AND capex_project_id IN (
      SELECT cp.id FROM public.capex_projects cp
      JOIN public.buildings b ON b.id = cp.building_id
      WHERE b.pm_id = public.current_pm_id()
    )
  );
CREATE POLICY cxp_landlord_select ON public.capex_payments FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.capex_projects cp
      JOIN public.properties p ON p.building_id = cp.building_id
      WHERE cp.id = capex_payments.capex_project_id
        AND p.landlord_id = auth.uid()
    )
  );

-- 5. Trigger: when a capex payment is recorded and funded from reserve, debit the building's reserve fund
CREATE OR REPLACE FUNCTION public.apply_capex_payment_to_reserve()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_building uuid;
BEGIN
  IF NEW.funded_from = 'reserve' THEN
    SELECT cp.building_id INTO v_building FROM public.capex_projects cp WHERE cp.id = NEW.capex_project_id;
    UPDATE public.buildings SET reserve_fund_balance = reserve_fund_balance - NEW.amount WHERE id = v_building;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS capex_payment_reserve_debit ON public.capex_payments;
CREATE TRIGGER capex_payment_reserve_debit AFTER INSERT ON public.capex_payments
  FOR EACH ROW EXECUTE FUNCTION public.apply_capex_payment_to_reserve();

-- 6. Billing engine: generate service charge invoices for a quarter
CREATE OR REPLACE FUNCTION public.pm_generate_service_charges(
  p_building_id uuid,
  p_period_start date
) RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_pm uuid;
  v_period_end date;
  v_due date;
  v_opex numeric(14,3);
  v_capex numeric(14,3);
  v_created integer := 0;
  r record;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT public.has_role(v_user, 'building_manager') THEN RAISE EXCEPTION 'Only PMs can generate'; END IF;
  v_pm := public.current_pm_id();
  IF NOT EXISTS (SELECT 1 FROM public.buildings WHERE id = p_building_id AND pm_id = v_pm) THEN
    RAISE EXCEPTION 'Not your building';
  END IF;

  SELECT service_charge_rate_per_sqm, capex_contribution_per_sqm
    INTO v_opex, v_capex
    FROM public.buildings WHERE id = p_building_id;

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
    INSERT INTO public.service_charge_invoices (
      building_id, property_id, landlord_id,
      period_start, period_end, due_date,
      area_sqm, opex_rate, capex_rate,
      opex_amount, capex_amount, total_amount
    ) VALUES (
      p_building_id, r.property_id, r.landlord_id,
      p_period_start, v_period_end, v_due,
      r.area, v_opex, v_capex,
      round(r.area * v_opex, 3),
      round(r.area * v_capex, 3),
      round(r.area * (v_opex + v_capex), 3)
    );
    v_created := v_created + 1;
  END LOOP;

  RETURN v_created;
END;
$$;

-- 7. Landlord: record payment + receipt for a service charge invoice
CREATE OR REPLACE FUNCTION public.landlord_pay_service_charge(
  p_invoice_id uuid,
  p_paid_via text,
  p_receipt_path text
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.service_charge_invoices WHERE id = p_invoice_id AND landlord_id = v_user) THEN
    RAISE EXCEPTION 'Not your invoice';
  END IF;
  UPDATE public.service_charge_invoices
    SET status = 'submitted',
        paid_at = now(),
        paid_via = NULLIF(btrim(p_paid_via), ''),
        receipt_path = NULLIF(btrim(p_receipt_path), '')
    WHERE id = p_invoice_id;
END;
$$;

-- 8. PM verifies the payment and credits reserve fund with capex portion
CREATE OR REPLACE FUNCTION public.pm_verify_service_charge(
  p_invoice_id uuid,
  p_approve boolean,
  p_remarks text
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_inv record;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT public.has_role(v_user, 'building_manager') THEN RAISE EXCEPTION 'Only PMs'; END IF;
  SELECT * INTO v_inv FROM public.service_charge_invoices WHERE id = p_invoice_id;
  IF v_inv IS NULL THEN RAISE EXCEPTION 'Invoice not found'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.buildings WHERE id = v_inv.building_id AND pm_id = public.current_pm_id()) THEN
    RAISE EXCEPTION 'Not your building';
  END IF;

  IF p_approve THEN
    UPDATE public.service_charge_invoices
      SET status = 'paid', verified_at = now(), verified_by = v_user
      WHERE id = p_invoice_id;
    UPDATE public.buildings
      SET reserve_fund_balance = reserve_fund_balance + v_inv.capex_amount
      WHERE id = v_inv.building_id;
  ELSE
    UPDATE public.service_charge_invoices
      SET status = 'pending', verified_at = now(), verified_by = v_user,
          paid_at = NULL, paid_via = NULL, receipt_path = NULL
      WHERE id = p_invoice_id;
  END IF;
END;
$$;
