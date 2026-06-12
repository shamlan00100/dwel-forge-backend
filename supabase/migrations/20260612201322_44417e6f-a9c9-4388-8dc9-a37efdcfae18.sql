
-- 1) Migrate agenda format: strings -> objects
UPDATE public.agm_meetings
SET agenda = (
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', gen_random_uuid()::text,
      'title', item,
      'resolution_type', 'ordinary'
    )
  ), '[]'::jsonb)
  FROM jsonb_array_elements_text(agenda) AS item
)
WHERE jsonb_typeof(agenda) = 'array'
  AND (jsonb_array_length(agenda) = 0 OR jsonb_typeof(agenda->0) = 'string');

-- 2) agm_meetings new columns
ALTER TABLE public.agm_meetings
  ADD COLUMN IF NOT EXISTS quorum_met boolean,
  ADD COLUMN IF NOT EXISTS is_postponed_session boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS parent_meeting_id uuid REFERENCES public.agm_meetings(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS minutes_path text;

-- 3) agm_proxies restructure (0 rows in prod)
UPDATE public.agm_proxies
SET agenda_votes = jsonb_build_object('votes', '[]'::jsonb, 'signed_name', NULL, 'signed_at', NULL);

ALTER TABLE public.agm_proxies
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active';
ALTER TABLE public.agm_proxies
  DROP CONSTRAINT IF EXISTS agm_proxies_status_check;
ALTER TABLE public.agm_proxies
  ADD CONSTRAINT agm_proxies_status_check CHECK (status IN ('active','revoked'));

CREATE UNIQUE INDEX IF NOT EXISTS uq_agm_proxies_active_per_meeting
  ON public.agm_proxies (agm_meeting_id, owner_id)
  WHERE agm_meeting_id IS NOT NULL AND status = 'active';

-- 4) Board terms
ALTER TABLE public.oa_board_members
  ADD COLUMN IF NOT EXISTS term_start date,
  ADD COLUMN IF NOT EXISTS term_end date;

UPDATE public.oa_board_members
SET term_start = COALESCE(term_start, created_at::date),
    term_end = COALESCE(term_end, (created_at::date) + interval '2 years')
WHERE term_start IS NULL OR term_end IS NULL;

CREATE OR REPLACE FUNCTION public.oa_board_default_term()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.term_start IS NULL THEN NEW.term_start := current_date; END IF;
  IF NEW.term_end IS NULL THEN NEW.term_end := (NEW.term_start + interval '2 years')::date; END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_oa_board_default_term ON public.oa_board_members;
CREATE TRIGGER trg_oa_board_default_term BEFORE INSERT ON public.oa_board_members
  FOR EACH ROW EXECUTE FUNCTION public.oa_board_default_term();

-- 5) service_charge_invoices.status CHECK
ALTER TABLE public.service_charge_invoices
  DROP CONSTRAINT IF EXISTS service_charge_invoices_status_check;
ALTER TABLE public.service_charge_invoices
  ADD CONSTRAINT service_charge_invoices_status_check
  CHECK (status IN ('pending','submitted','paid'));

-- 6) owner_voting_status view
DROP VIEW IF EXISTS public.owner_voting_status;
CREATE VIEW public.owner_voting_status
WITH (security_invoker=true) AS
SELECT
  p.building_id,
  p.landlord_id,
  count(*)::int AS units_count,
  COALESCE(sum(p.area_sqm), 0)::numeric AS total_area_sqm,
  EXISTS (
    SELECT 1 FROM public.service_charge_invoices sci
    WHERE sci.landlord_id = p.landlord_id
      AND sci.building_id = p.building_id
      AND sci.status <> 'paid'
      AND sci.due_date < now()
  ) AS has_arrears
FROM public.properties p
WHERE p.landlord_id IS NOT NULL
GROUP BY p.building_id, p.landlord_id;

GRANT SELECT ON public.owner_voting_status TO authenticated, service_role;

-- 7) Proxy assignment RPC
CREATE OR REPLACE FUNCTION public.assign_agm_proxy(
  p_meeting_id uuid,
  p_holder_id uuid,
  p_votes jsonb,
  p_signed_name text
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user uuid := auth.uid();
  v_meeting record;
  v_owner_status record;
  v_all_special boolean;
  v_total_area numeric;
  v_owner_area numeric;
  v_holder_load numeric;
  v_holder_area numeric;
  v_id uuid;
  v_has_incomplete boolean;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF p_holder_id IS NULL THEN RAISE EXCEPTION 'Proxy holder required'; END IF;
  IF p_holder_id = v_user THEN RAISE EXCEPTION 'You cannot assign a proxy to yourself'; END IF;

  SELECT * INTO v_meeting FROM public.agm_meetings WHERE id = p_meeting_id;
  IF v_meeting.id IS NULL THEN RAISE EXCEPTION 'Meeting not found'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.properties
    WHERE building_id = v_meeting.building_id AND landlord_id = v_user
  ) THEN
    RAISE EXCEPTION 'You are not a registered owner in this building';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.properties
    WHERE building_id = v_meeting.building_id AND landlord_id = p_holder_id
  ) THEN
    RAISE EXCEPTION 'Proxy holder must be a co-owner in the same building';
  END IF;

  -- (a) one active proxy per owner per meeting
  IF EXISTS (
    SELECT 1 FROM public.agm_proxies
    WHERE agm_meeting_id = p_meeting_id AND owner_id = v_user AND status = 'active'
  ) THEN
    RAISE EXCEPTION 'You already have an active proxy for this meeting (Art 59 — one proxy per owner). Revoke it first.';
  END IF;

  -- (d) mutual exclusion: no accepted RSVP
  IF EXISTS (
    SELECT 1 FROM public.agm_rsvps
    WHERE meeting_id = p_meeting_id AND owner_id = v_user AND response = 'accepted'
  ) THEN
    RAISE EXCEPTION 'You have RSVP''d as attending. Change your RSVP before assigning a proxy.';
  END IF;

  -- all items special/termination?
  SELECT COALESCE(bool_and(COALESCE(item->>'resolution_type','ordinary') IN ('special','termination')), false)
    INTO v_all_special
    FROM jsonb_array_elements(v_meeting.agenda) AS item;

  SELECT * INTO v_owner_status FROM public.owner_voting_status
    WHERE building_id = v_meeting.building_id AND landlord_id = v_user;

  -- (b) arrears block
  IF COALESCE(v_owner_status.has_arrears, false) AND NOT v_all_special THEN
    RAISE EXCEPTION 'You have unpaid service charges past due (Art 59). Proxy assignment is only allowed when every agenda item is a special or termination resolution.';
  END IF;

  -- (c) 10% cap
  SELECT COALESCE(sum(area_sqm), 0) INTO v_total_area
    FROM public.properties WHERE building_id = v_meeting.building_id;

  SELECT EXISTS (
    SELECT 1 FROM public.properties
    WHERE building_id = v_meeting.building_id
      AND landlord_id IS NOT NULL
      AND (area_sqm IS NULL OR area_sqm = 0)
  ) INTO v_has_incomplete;

  IF NOT v_has_incomplete AND v_total_area > 0 THEN
    v_owner_area := COALESCE(v_owner_status.total_area_sqm, 0);

    SELECT COALESCE(total_area_sqm, 0) INTO v_holder_area
      FROM public.owner_voting_status
      WHERE building_id = v_meeting.building_id AND landlord_id = p_holder_id;

    SELECT COALESCE(sum(o.total_area_sqm), 0) INTO v_holder_load
      FROM public.agm_proxies ap
      JOIN public.owner_voting_status o
        ON o.building_id = v_meeting.building_id AND o.landlord_id = ap.owner_id
      WHERE ap.agm_meeting_id = p_meeting_id
        AND ap.proxy_holder_id = p_holder_id
        AND ap.status = 'active';

    v_holder_load := COALESCE(v_holder_area,0) + COALESCE(v_holder_load,0) + v_owner_area;

    IF (v_owner_area / v_total_area) <= 0.10
       AND (v_holder_load / v_total_area) > 0.10 THEN
      RAISE EXCEPTION 'Proxy cap exceeded (Art 59 — 10%%). The proxy holder''s combined entitlement would exceed 10%% of the building.';
    END IF;
  END IF;

  INSERT INTO public.agm_proxies (
    building_id, owner_id, proxy_holder_id, meeting_date, agm_meeting_id,
    agenda_votes, document_url, status
  ) VALUES (
    v_meeting.building_id, v_user, p_holder_id,
    v_meeting.scheduled_at::date, p_meeting_id,
    jsonb_build_object(
      'votes', COALESCE(p_votes, '[]'::jsonb),
      'signed_name', p_signed_name,
      'signed_at', now()
    ),
    NULL, 'active'
  ) RETURNING id INTO v_id;

  RETURN v_id;
END $$;

-- Postponed session RPC
CREATE OR REPLACE FUNCTION public.create_postponed_session(
  p_meeting_id uuid,
  p_scheduled_at timestamptz,
  p_location text
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user uuid := auth.uid();
  v_m record;
  v_new uuid;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT * INTO v_m FROM public.agm_meetings WHERE id = p_meeting_id;
  IF v_m.id IS NULL THEN RAISE EXCEPTION 'Meeting not found'; END IF;
  IF NOT public.is_pm_of_building(v_m.building_id) THEN
    RAISE EXCEPTION 'Only the building manager can create a postponed session';
  END IF;
  INSERT INTO public.agm_meetings (
    building_id, title, scheduled_at, location, agenda, status,
    created_by, is_postponed_session, parent_meeting_id
  ) VALUES (
    v_m.building_id,
    v_m.title || ' (Postponed)',
    p_scheduled_at,
    COALESCE(NULLIF(btrim(p_location),''), v_m.location),
    v_m.agenda, 'scheduled',
    v_user, true, v_m.id
  ) RETURNING id INTO v_new;
  RETURN v_new;
END $$;

-- RSVP guard
CREATE OR REPLACE FUNCTION public.enforce_rsvp_no_active_proxy()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.response = 'accepted' AND EXISTS (
    SELECT 1 FROM public.agm_proxies
    WHERE agm_meeting_id = NEW.meeting_id
      AND owner_id = NEW.owner_id
      AND status = 'active'
  ) THEN
    RAISE EXCEPTION 'You have an active proxy for this meeting. Revoke it before RSVPing as attending.';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_rsvp_no_active_proxy ON public.agm_rsvps;
CREATE TRIGGER trg_rsvp_no_active_proxy
  BEFORE INSERT OR UPDATE ON public.agm_rsvps
  FOR EACH ROW EXECUTE FUNCTION public.enforce_rsvp_no_active_proxy();
