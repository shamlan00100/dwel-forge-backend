
ALTER TABLE public.agm_meetings
  ADD COLUMN IF NOT EXISTS voting_status text NOT NULL DEFAULT 'not_open'
    CHECK (voting_status IN ('not_open','open','closed'));

CREATE TABLE IF NOT EXISTS public.agm_votes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id uuid NOT NULL REFERENCES public.agm_meetings(id) ON DELETE CASCADE,
  agenda_item_id text NOT NULL,
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  vote text NOT NULL CHECK (vote IN ('yes','no','abstain')),
  channel text NOT NULL CHECK (channel IN ('electronic','in_person')),
  cast_at timestamptz NOT NULL DEFAULT now(),
  recorded_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (meeting_id, agenda_item_id, owner_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.agm_votes TO authenticated;
GRANT ALL ON public.agm_votes TO service_role;

ALTER TABLE public.agm_votes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "agm_votes_select_visible" ON public.agm_votes
  FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(),'super_admin')
    OR EXISTS (
      SELECT 1 FROM public.agm_meetings m
      WHERE m.id = meeting_id
        AND (
          public.is_pm_of_building(m.building_id)
          OR EXISTS (
            SELECT 1 FROM public.properties p
            WHERE p.building_id = m.building_id AND p.landlord_id = auth.uid()
          )
        )
    )
  );

CREATE POLICY "agm_votes_admin_all" ON public.agm_votes
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin'))
  WITH CHECK (public.has_role(auth.uid(),'super_admin'));

CREATE TRIGGER agm_votes_touch BEFORE UPDATE ON public.agm_votes
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE INDEX IF NOT EXISTS idx_agm_votes_meeting ON public.agm_votes(meeting_id);

-- Open/close voting
CREATE OR REPLACE FUNCTION public.set_agm_voting_status(p_meeting_id uuid, p_status text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_m record;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF p_status NOT IN ('not_open','open','closed') THEN RAISE EXCEPTION 'Invalid status'; END IF;
  SELECT * INTO v_m FROM public.agm_meetings WHERE id = p_meeting_id;
  IF v_m.id IS NULL THEN RAISE EXCEPTION 'Meeting not found'; END IF;
  IF NOT public.is_pm_of_building(v_m.building_id) THEN
    RAISE EXCEPTION 'Only the building manager can change voting status';
  END IF;
  UPDATE public.agm_meetings SET voting_status = p_status WHERE id = p_meeting_id;
END $$;

-- Cast / update a vote (direct or PM in-person)
CREATE OR REPLACE FUNCTION public.cast_agm_vote(
  p_meeting_id uuid,
  p_agenda_item_id text,
  p_vote text,
  p_channel text DEFAULT 'electronic',
  p_owner_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_m record;
  v_owner uuid;
  v_item jsonb;
  v_type text;
  v_has_arrears boolean;
  v_id uuid;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF p_vote NOT IN ('yes','no','abstain') THEN RAISE EXCEPTION 'Invalid vote'; END IF;
  IF p_channel NOT IN ('electronic','in_person') THEN RAISE EXCEPTION 'Invalid channel'; END IF;

  SELECT * INTO v_m FROM public.agm_meetings WHERE id = p_meeting_id;
  IF v_m.id IS NULL THEN RAISE EXCEPTION 'Meeting not found'; END IF;
  IF v_m.voting_status <> 'open' THEN
    RAISE EXCEPTION 'Voting is not open for this meeting';
  END IF;

  IF p_channel = 'in_person' THEN
    IF NOT public.is_pm_of_building(v_m.building_id) THEN
      RAISE EXCEPTION 'Only the building manager can record in-person votes';
    END IF;
    IF p_owner_id IS NULL THEN RAISE EXCEPTION 'owner_id required for in-person vote'; END IF;
    v_owner := p_owner_id;
  ELSE
    v_owner := v_user;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.properties
    WHERE building_id = v_m.building_id AND landlord_id = v_owner
  ) THEN
    RAISE EXCEPTION 'Voter is not a registered owner in this building';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.agm_proxies
    WHERE agm_meeting_id = p_meeting_id AND owner_id = v_owner AND status = 'active'
  ) THEN
    RAISE EXCEPTION 'This owner has an active proxy for this meeting; the proxy holder votes on their behalf';
  END IF;

  SELECT item INTO v_item
    FROM jsonb_array_elements(v_m.agenda) AS item
   WHERE item->>'id' = p_agenda_item_id
   LIMIT 1;
  IF v_item IS NULL THEN RAISE EXCEPTION 'Agenda item not found'; END IF;
  v_type := COALESCE(v_item->>'resolution_type','ordinary');

  SELECT has_arrears INTO v_has_arrears
    FROM public.owner_voting_status
   WHERE building_id = v_m.building_id AND landlord_id = v_owner;

  IF v_type = 'ordinary' AND COALESCE(v_has_arrears, false) THEN
    RAISE EXCEPTION 'Owner has unpaid service charges past due — cannot vote on ordinary resolutions (Art 59)';
  END IF;

  INSERT INTO public.agm_votes (meeting_id, agenda_item_id, owner_id, vote, channel, recorded_by)
  VALUES (p_meeting_id, p_agenda_item_id, v_owner, p_vote, p_channel, v_user)
  ON CONFLICT (meeting_id, agenda_item_id, owner_id) DO UPDATE
    SET vote = EXCLUDED.vote,
        channel = EXCLUDED.channel,
        cast_at = now(),
        recorded_by = v_user
  RETURNING id INTO v_id;

  RETURN v_id;
END $$;
