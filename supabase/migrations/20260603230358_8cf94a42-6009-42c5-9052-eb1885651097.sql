
-- 1. Add invite code columns
ALTER TABLE public.buildings ADD COLUMN IF NOT EXISTS building_code text UNIQUE;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS unit_key text UNIQUE;

-- 2. Code generators
CREATE OR REPLACE FUNCTION public.gen_building_code()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  candidate text;
  attempts int := 0;
BEGIN
  IF NEW.building_code IS NOT NULL AND NEW.building_code <> '' THEN
    RETURN NEW;
  END IF;
  LOOP
    candidate := 'BLDG-' || upper(substr(replace(gen_random_uuid()::text,'-',''), 1, 6));
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.buildings WHERE building_code = candidate);
    attempts := attempts + 1;
    IF attempts > 10 THEN
      RAISE EXCEPTION 'Could not generate unique building_code';
    END IF;
  END LOOP;
  NEW.building_code := candidate;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.gen_unit_key()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  candidate text;
  attempts int := 0;
BEGIN
  IF NEW.unit_key IS NOT NULL AND NEW.unit_key <> '' THEN
    RETURN NEW;
  END IF;
  LOOP
    candidate := 'UNIT-' || upper(substr(replace(gen_random_uuid()::text,'-',''), 1, 6));
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.properties WHERE unit_key = candidate);
    attempts := attempts + 1;
    IF attempts > 10 THEN
      RAISE EXCEPTION 'Could not generate unique unit_key';
    END IF;
  END LOOP;
  NEW.unit_key := candidate;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_gen_building_code ON public.buildings;
CREATE TRIGGER trg_gen_building_code
  BEFORE INSERT ON public.buildings
  FOR EACH ROW EXECUTE FUNCTION public.gen_building_code();

DROP TRIGGER IF EXISTS trg_gen_unit_key ON public.properties;
CREATE TRIGGER trg_gen_unit_key
  BEFORE INSERT ON public.properties
  FOR EACH ROW EXECUTE FUNCTION public.gen_unit_key();

-- 3. Backfill existing rows
UPDATE public.buildings
  SET building_code = 'BLDG-' || upper(substr(replace(gen_random_uuid()::text,'-',''), 1, 6))
  WHERE building_code IS NULL;

UPDATE public.properties
  SET unit_key = 'UNIT-' || upper(substr(replace(gen_random_uuid()::text,'-',''), 1, 6))
  WHERE unit_key IS NULL;

-- 4. Onboarding lookup policies (allow authenticated users to resolve a code -> id)
DROP POLICY IF EXISTS "Authenticated can look up buildings by code" ON public.buildings;
CREATE POLICY "Authenticated can look up buildings by code"
  ON public.buildings FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Authenticated can look up properties by unit key" ON public.properties;
CREATE POLICY "Authenticated can look up properties by unit key"
  ON public.properties FOR SELECT
  TO authenticated
  USING (true);
