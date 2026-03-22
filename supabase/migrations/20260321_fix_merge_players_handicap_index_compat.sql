-- Compatibility shim for legacy merge_players implementations
-- that still reference players.handicap_index instead of players.index.

ALTER TABLE public.players
ADD COLUMN IF NOT EXISTS handicap_index numeric;

UPDATE public.players
SET handicap_index = "index"
WHERE handicap_index IS DISTINCT FROM "index";

CREATE OR REPLACE FUNCTION public.sync_players_handicap_index_compat()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW."index" IS NULL AND NEW.handicap_index IS NOT NULL THEN
      NEW."index" := NEW.handicap_index;
    ELSIF NEW.handicap_index IS NULL AND NEW."index" IS NOT NULL THEN
      NEW.handicap_index := NEW."index";
    ELSIF NEW."index" IS DISTINCT FROM NEW.handicap_index THEN
      NEW.handicap_index := NEW."index";
    END IF;

    RETURN NEW;
  END IF;

  IF NEW."index" IS DISTINCT FROM OLD."index" THEN
    NEW.handicap_index := NEW."index";
  ELSIF NEW.handicap_index IS DISTINCT FROM OLD.handicap_index THEN
    NEW."index" := NEW.handicap_index;
  ELSIF NEW.handicap_index IS NULL AND NEW."index" IS NOT NULL THEN
    NEW.handicap_index := NEW."index";
  ELSIF NEW."index" IS NULL AND NEW.handicap_index IS NOT NULL THEN
    NEW."index" := NEW.handicap_index;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_players_handicap_index_compat ON public.players;

CREATE TRIGGER trg_sync_players_handicap_index_compat
BEFORE INSERT OR UPDATE ON public.players
FOR EACH ROW
EXECUTE FUNCTION public.sync_players_handicap_index_compat();
