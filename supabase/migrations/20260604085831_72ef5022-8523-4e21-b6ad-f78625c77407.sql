
ALTER TABLE public.vendors
  ADD COLUMN IF NOT EXISTS invite_code text UNIQUE,
  ADD COLUMN IF NOT EXISTS cr_number text,
  ADD COLUMN IF NOT EXISTS merchant_id text;

ALTER TABLE public.vendors DROP CONSTRAINT IF EXISTS vendors_payout_iban_check;

CREATE OR REPLACE FUNCTION public.gen_vendor_invite_code()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE candidate text; attempts int := 0;
BEGIN
  IF NEW.invite_code IS NOT NULL AND NEW.invite_code <> '' THEN RETURN NEW; END IF;
  LOOP
    candidate := 'VND-' || upper(substr(replace(gen_random_uuid()::text,'-',''), 1, 6));
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.vendors WHERE invite_code = candidate);
    attempts := attempts + 1;
    IF attempts > 10 THEN RAISE EXCEPTION 'Could not generate unique invite_code'; END IF;
  END LOOP;
  NEW.invite_code := candidate;
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS trg_vendors_invite_code ON public.vendors;
CREATE TRIGGER trg_vendors_invite_code
  BEFORE INSERT ON public.vendors
  FOR EACH ROW EXECUTE FUNCTION public.gen_vendor_invite_code();

UPDATE public.vendors
SET invite_code = 'VND-' || upper(substr(replace(gen_random_uuid()::text,'-',''), 1, 6))
WHERE invite_code IS NULL;

CREATE OR REPLACE FUNCTION public.vendor_claim_invite(p_code text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_vendor_id uuid;
  v_existing uuid;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT id, profile_id INTO v_vendor_id, v_existing
    FROM public.vendors WHERE invite_code = btrim(p_code) LIMIT 1;
  IF v_vendor_id IS NULL THEN RAISE EXCEPTION 'Invalid invite code'; END IF;
  IF v_existing IS NOT NULL AND v_existing <> v_user THEN
    RAISE EXCEPTION 'Invite already claimed';
  END IF;
  UPDATE public.vendors SET profile_id = v_user WHERE id = v_vendor_id;
  INSERT INTO public.user_roles (user_id, role) VALUES (v_user, 'vendor')
    ON CONFLICT (user_id, role) DO NOTHING;
  UPDATE public.profiles SET role = 'vendor' WHERE id = v_user;
  RETURN v_vendor_id;
END; $$;
