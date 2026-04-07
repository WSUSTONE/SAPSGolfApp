-- Fix trigger function for tournament_scores index updates.
-- The current tournament_scores schema uses player_id directly (no tournament_player_id column).

CREATE OR REPLACE FUNCTION public.trg_update_index_on_tournament_score()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_player_id uuid;
BEGIN
  v_player_id := NEW.player_id;

  IF v_player_id IS NULL THEN
    RETURN NEW;
  END IF;

  -- Fire on INSERT with gross_score, or UPDATE where gross_score is newly set/changed.
  IF (TG_OP = 'INSERT' AND NEW.gross_score IS NOT NULL)
  OR (TG_OP = 'UPDATE' AND OLD.gross_score IS DISTINCT FROM NEW.gross_score AND NEW.gross_score IS NOT NULL)
  THEN
    PERFORM public.update_player_index_combined(v_player_id);
  END IF;

  RETURN NEW;
END;
$$;
