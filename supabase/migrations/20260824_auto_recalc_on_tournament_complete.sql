-- =============================================================================
-- Auto-recalc player indexes when a tournament leaves its in-progress state.
--
-- Tournament scores are held out of the live index while the tournament is being
-- played (get_player_tournament_differentials / _handicap_card skip status IN
-- ('active','in_progress','in_play')), so there's no mid-round index drift. The
-- moment an admin marks the tournament out of that state (Completed), those
-- scores become eligible — this trigger re-aggregates and refreshes every
-- affected player's index so they fold in automatically, no button press.
--
-- Mirrors admin_recalc_tournament_results (touch scores → refresh combined index)
-- but fires on the tournaments.status transition instead of a manual RPC.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.auto_recalc_on_tournament_complete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Fire only on the transition OUT of an in-progress state (e.g. active →
  -- completed). No-op for any other status change.
  IF COALESCE(OLD.status, '') IN ('active', 'in_progress', 'in_play')
     AND COALESCE(NEW.status, '') NOT IN ('active', 'in_progress', 'in_play') THEN

    -- Re-fire the aggregator on every score row (no-op UPDATE) so any missing
    -- differentials are (re)written now that the tournament is countable.
    UPDATE public.tournament_scores ts
       SET updated_at = ts.updated_at
     WHERE ts.tournament_id = NEW.id;

    -- Refresh the combined index for every player who has a score here.
    PERFORM public.update_player_index_combined(player_id)
       FROM (
         SELECT DISTINCT player_id
           FROM public.tournament_scores
          WHERE tournament_id = NEW.id
       ) AS players;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_auto_recalc_on_tournament_complete ON public.tournaments;
CREATE TRIGGER trg_auto_recalc_on_tournament_complete
AFTER UPDATE OF status ON public.tournaments
FOR EACH ROW
EXECUTE FUNCTION public.auto_recalc_on_tournament_complete();
