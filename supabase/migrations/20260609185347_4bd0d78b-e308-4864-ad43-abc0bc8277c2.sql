
-- 1. maintenance_tickets additive columns
ALTER TABLE public.maintenance_tickets
  ADD COLUMN IF NOT EXISTS scope text NOT NULL DEFAULT 'unit',
  ADD COLUMN IF NOT EXISTS liability text NOT NULL DEFAULT 'unassigned',
  ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'other',
  ADD COLUMN IF NOT EXISTS building_id uuid,
  ADD COLUMN IF NOT EXISTS reporter_id uuid,
  ADD COLUMN IF NOT EXISTS reporter_role text NOT NULL DEFAULT 'tenant',
  ADD COLUMN IF NOT EXISTS approval_status text NOT NULL DEFAULT 'not_required',
  ADD COLUMN IF NOT EXISTS approval_comment text,
  ADD COLUMN IF NOT EXISTS approved_by uuid,
  ADD COLUMN IF NOT EXISTS approved_at timestamptz,
  ADD COLUMN IF NOT EXISTS payer_type text NOT NULL DEFAULT 'owner',
  ADD COLUMN IF NOT EXISTS selected_quote_id uuid,
  ADD COLUMN IF NOT EXISTS resolved_at timestamptz,
  ADD COLUMN IF NOT EXISTS ledger_posted_at timestamptz;

-- backfill building_id, reporter_id from existing data
UPDATE public.maintenance_tickets t
  SET building_id = p.building_id
  FROM public.properties p
  WHERE t.property_id = p.id AND t.building_id IS NULL;

UPDATE public.maintenance_tickets
  SET reporter_id = tenant_id
  WHERE reporter_id IS NULL AND tenant_id IS NOT NULL;

-- 2. buildings policy toggle
ALTER TABLE public.buildings
  ADD COLUMN IF NOT EXISTS maintenance_coverage_policy boolean NOT NULL DEFAULT false;

-- 3. maintenance_quotes
CREATE TABLE IF NOT EXISTS public.maintenance_quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.maintenance_tickets(id) ON DELETE CASCADE,
  vendor_id uuid NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  price numeric(14,3) NOT NULL CHECK (price >= 0),
  eta_days integer NOT NULL CHECK (eta_days >= 0),
  notes text,
  status text NOT NULL DEFAULT 'submitted',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (ticket_id, vendor_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.maintenance_quotes TO authenticated;
GRANT ALL ON public.maintenance_quotes TO service_role;
ALTER TABLE public.maintenance_quotes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Vendor manages own quotes" ON public.maintenance_quotes
  FOR ALL TO authenticated
  USING (vendor_id IN (SELECT id FROM public.vendors WHERE profile_id = auth.uid()))
  WITH CHECK (vendor_id IN (SELECT id FROM public.vendors WHERE profile_id = auth.uid()));

CREATE POLICY "Owner of ticket unit can view quotes" ON public.maintenance_quotes
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.maintenance_tickets t
    JOIN public.properties p ON p.id = t.property_id
    WHERE t.id = maintenance_quotes.ticket_id AND p.landlord_id = auth.uid()
  ));

CREATE POLICY "PM of building can view quotes" ON public.maintenance_quotes
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.maintenance_tickets t
    WHERE t.id = maintenance_quotes.ticket_id
      AND public.bm_can_see_property(t.property_id)
  ));

-- cap quotes at 3 per ticket
CREATE OR REPLACE FUNCTION public.cap_maintenance_quotes()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF (SELECT count(*) FROM public.maintenance_quotes WHERE ticket_id = NEW.ticket_id AND status = 'submitted') >= 3 THEN
    RAISE EXCEPTION 'Maximum 3 active quotes per ticket reached';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_cap_maintenance_quotes ON public.maintenance_quotes;
CREATE TRIGGER trg_cap_maintenance_quotes BEFORE INSERT ON public.maintenance_quotes
  FOR EACH ROW EXECUTE FUNCTION public.cap_maintenance_quotes();

DROP TRIGGER IF EXISTS trg_quotes_updated_at ON public.maintenance_quotes;
CREATE TRIGGER trg_quotes_updated_at BEFORE UPDATE ON public.maintenance_quotes
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- 4. maintenance_payments
CREATE TABLE IF NOT EXISTS public.maintenance_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.maintenance_tickets(id) ON DELETE CASCADE,
  payer_type text NOT NULL,
  payer_id uuid,
  amount numeric(14,3) NOT NULL CHECK (amount >= 0),
  status text NOT NULL DEFAULT 'pending',
  method text,
  reference_code text,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.maintenance_payments TO authenticated;
GRANT ALL ON public.maintenance_payments TO service_role;
ALTER TABLE public.maintenance_payments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Payer can see own payments" ON public.maintenance_payments
  FOR SELECT TO authenticated
  USING (payer_id = auth.uid());

CREATE POLICY "Owner/PM of ticket can view payments" ON public.maintenance_payments
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.maintenance_tickets t
    JOIN public.properties p ON p.id = t.property_id
    WHERE t.id = maintenance_payments.ticket_id
      AND (p.landlord_id = auth.uid() OR public.bm_can_see_property(t.property_id))
  ));

CREATE POLICY "Owner/PM of ticket can write payments" ON public.maintenance_payments
  FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.maintenance_tickets t
    JOIN public.properties p ON p.id = t.property_id
    WHERE t.id = maintenance_payments.ticket_id
      AND (p.landlord_id = auth.uid() OR public.bm_can_see_property(t.property_id))
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.maintenance_tickets t
    JOIN public.properties p ON p.id = t.property_id
    WHERE t.id = maintenance_payments.ticket_id
      AND (p.landlord_id = auth.uid() OR public.bm_can_see_property(t.property_id))
  ));

DROP TRIGGER IF EXISTS trg_payments_updated_at ON public.maintenance_payments;
CREATE TRIGGER trg_payments_updated_at BEFORE UPDATE ON public.maintenance_payments
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- 5. maintenance_ticket_events (audit trail)
CREATE TABLE IF NOT EXISTS public.maintenance_ticket_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.maintenance_tickets(id) ON DELETE CASCADE,
  actor_id uuid,
  event_type text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.maintenance_ticket_events TO authenticated;
GRANT ALL ON public.maintenance_ticket_events TO service_role;
ALTER TABLE public.maintenance_ticket_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Stakeholders can read events" ON public.maintenance_ticket_events
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.maintenance_tickets t
    JOIN public.properties p ON p.id = t.property_id
    WHERE t.id = maintenance_ticket_events.ticket_id
      AND (
        t.tenant_id = auth.uid()
        OR t.reporter_id = auth.uid()
        OR p.landlord_id = auth.uid()
        OR public.bm_can_see_property(t.property_id)
        OR t.assigned_vendor_id IN (SELECT id FROM public.vendors WHERE profile_id = auth.uid())
      )
  ));

CREATE POLICY "Stakeholders can insert events" ON public.maintenance_ticket_events
  FOR INSERT TO authenticated
  WITH CHECK (
    actor_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.maintenance_tickets t
      JOIN public.properties p ON p.id = t.property_id
      WHERE t.id = maintenance_ticket_events.ticket_id
        AND (
          t.tenant_id = auth.uid()
          OR t.reporter_id = auth.uid()
          OR p.landlord_id = auth.uid()
          OR public.bm_can_see_property(t.property_id)
          OR t.assigned_vendor_id IN (SELECT id FROM public.vendors WHERE profile_id = auth.uid())
        )
    )
  );

-- 6. Routing brain
CREATE OR REPLACE FUNCTION public.route_maintenance_ticket(p_ticket_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_ticket record;
  v_policy boolean;
  v_is_resident_owner boolean := false;
BEGIN
  SELECT t.*, p.building_id AS p_building, p.landlord_id AS p_landlord, p.is_owner_occupied
    INTO v_ticket
    FROM public.maintenance_tickets t
    JOIN public.properties p ON p.id = t.property_id
   WHERE t.id = p_ticket_id;
  IF v_ticket.id IS NULL THEN RAISE EXCEPTION 'Ticket not found'; END IF;

  SELECT maintenance_coverage_policy INTO v_policy FROM public.buildings WHERE id = v_ticket.p_building;

  IF v_ticket.reporter_id = v_ticket.p_landlord AND COALESCE(v_ticket.is_owner_occupied, false) THEN
    v_is_resident_owner := true;
  END IF;

  IF v_ticket.scope = 'building' THEN
    UPDATE public.maintenance_tickets SET liability = 'building', approval_status = 'not_required'
      WHERE id = p_ticket_id;
  ELSIF COALESCE(v_policy, false) THEN
    UPDATE public.maintenance_tickets SET liability = 'building', approval_status = 'not_required'
      WHERE id = p_ticket_id;
  ELSE
    IF v_is_resident_owner THEN
      UPDATE public.maintenance_tickets SET liability = 'owner', approval_status = 'not_required'
        WHERE id = p_ticket_id;
    ELSE
      UPDATE public.maintenance_tickets SET liability = 'owner', approval_status = 'pending'
        WHERE id = p_ticket_id;
    END IF;
  END IF;
END $$;

-- 7. trigger to route on insert
CREATE OR REPLACE FUNCTION public.trg_route_ticket_after_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.building_id IS NULL THEN
    SELECT building_id INTO NEW.building_id FROM public.properties WHERE id = NEW.property_id;
  END IF;
  INSERT INTO public.maintenance_ticket_events(ticket_id, actor_id, event_type, payload)
    VALUES (NEW.id, COALESCE(NEW.reporter_id, NEW.tenant_id), 'created',
            jsonb_build_object('title', NEW.title, 'scope', NEW.scope, 'category', NEW.category));
  PERFORM public.route_maintenance_ticket(NEW.id);
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_route_ticket ON public.maintenance_tickets;
CREATE TRIGGER trg_route_ticket AFTER INSERT ON public.maintenance_tickets
  FOR EACH ROW EXECUTE FUNCTION public.trg_route_ticket_after_insert();

-- 8. status change audit + auto ledger
CREATE OR REPLACE FUNCTION public.trg_ticket_status_audit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO public.maintenance_ticket_events(ticket_id, actor_id, event_type, payload)
      VALUES (NEW.id, auth.uid(), 'status_change',
              jsonb_build_object('from', OLD.status, 'to', NEW.status));
    IF NEW.status = 'resolved' AND OLD.status <> 'resolved' THEN
      NEW.resolved_at := now();
    END IF;
  END IF;
  IF NEW.liability IS DISTINCT FROM OLD.liability THEN
    INSERT INTO public.maintenance_ticket_events(ticket_id, actor_id, event_type, payload)
      VALUES (NEW.id, auth.uid(), 'liability_set',
              jsonb_build_object('from', OLD.liability, 'to', NEW.liability));
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_ticket_audit ON public.maintenance_tickets;
CREATE TRIGGER trg_ticket_audit BEFORE UPDATE ON public.maintenance_tickets
  FOR EACH ROW EXECUTE FUNCTION public.trg_ticket_status_audit();

-- 9. Owner selects a quote
CREATE OR REPLACE FUNCTION public.select_maintenance_quote(p_quote_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_quote record;
  v_user uuid := auth.uid();
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT q.*, t.property_id, p.landlord_id
    INTO v_quote
    FROM public.maintenance_quotes q
    JOIN public.maintenance_tickets t ON t.id = q.ticket_id
    JOIN public.properties p ON p.id = t.property_id
   WHERE q.id = p_quote_id;
  IF v_quote.id IS NULL THEN RAISE EXCEPTION 'Quote not found'; END IF;
  IF v_quote.landlord_id <> v_user THEN RAISE EXCEPTION 'Not your unit'; END IF;

  UPDATE public.maintenance_quotes SET status = 'rejected'
    WHERE ticket_id = v_quote.ticket_id AND id <> p_quote_id AND status = 'submitted';
  UPDATE public.maintenance_quotes SET status = 'selected' WHERE id = p_quote_id;
  UPDATE public.maintenance_tickets
     SET selected_quote_id = p_quote_id,
         assigned_vendor_id = v_quote.vendor_id,
         estimated_cost = v_quote.price,
         status = 'assigned'
   WHERE id = v_quote.ticket_id;

  INSERT INTO public.maintenance_ticket_events(ticket_id, actor_id, event_type, payload)
    VALUES (v_quote.ticket_id, v_user, 'quote_selected',
            jsonb_build_object('quote_id', p_quote_id, 'vendor_id', v_quote.vendor_id, 'price', v_quote.price));
END $$;

-- 10. Promote ticket to CAPEX
CREATE OR REPLACE FUNCTION public.promote_ticket_to_capex(p_ticket_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_ticket record;
  v_capex_id uuid;
  v_user uuid := auth.uid();
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT * INTO v_ticket FROM public.maintenance_tickets WHERE id = p_ticket_id;
  IF v_ticket.id IS NULL THEN RAISE EXCEPTION 'Ticket not found'; END IF;
  IF NOT public.is_pm_of_building(v_ticket.building_id) THEN
    RAISE EXCEPTION 'Only the building manager can promote to CAPEX';
  END IF;

  INSERT INTO public.capex_projects(building_id, title, description, estimated_cost, status, created_by)
    VALUES (v_ticket.building_id, v_ticket.title, v_ticket.description,
            COALESCE(v_ticket.estimated_cost, 0), 'proposed', v_user)
  RETURNING id INTO v_capex_id;

  INSERT INTO public.maintenance_ticket_events(ticket_id, actor_id, event_type, payload)
    VALUES (p_ticket_id, v_user, 'capex_promoted', jsonb_build_object('capex_project_id', v_capex_id));

  RETURN v_capex_id;
END $$;
