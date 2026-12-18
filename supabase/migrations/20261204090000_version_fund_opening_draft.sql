-- Adapted from the B1 version guard. This migration covers annual draft writes.
-- The constant default establishes a per-row baseline without rewriting historic payloads.
ALTER TABLE public.user_app_state
  ADD COLUMN b1i4_version uuid NOT NULL DEFAULT 'f432bcde-4d7c-4c72-9d0b-9a358eea4960',
  ADD COLUMN b1i4_expected uuid;

CREATE FUNCTION public.fund_opening_write_version() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
DECLARE
  required_version uuid := '00000000-0000-0000-0000-000000000000';
  opening_write boolean;
BEGIN
  opening_write := NEW.current_year = 2027
    AND NEW.fund_data #> '{annualData,aperturaFondo2027}' IS NOT NULL;

  IF TG_OP = 'UPDATE' THEN
    required_version := OLD.b1i4_version;
    opening_write := opening_write OR (OLD.current_year = 2027
      AND OLD.fund_data #> '{annualData,aperturaFondo2027}' IS NOT NULL);
  END IF;

  IF (opening_write OR NEW.b1i4_expected IS NOT NULL)
    AND NEW.b1i4_expected IS DISTINCT FROM required_version THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'STATE_VERSION_CONFLICT';
  END IF;

  NEW.b1i4_version := gen_random_uuid();
  NEW.b1i4_expected := NULL;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.fund_opening_write_version() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER zz_fund_opening_write_version
  BEFORE INSERT OR UPDATE ON public.user_app_state
  FOR EACH ROW EXECUTE FUNCTION public.fund_opening_write_version();
