-- =============================================================================
-- Server-side scoring window for tournaments.
--
-- Tournament scores must not be editable before the round's date. A BEFORE
-- INSERT/UPDATE trigger on tournament_scores enforces this for EVERY write path
-- (upsert_b3o4_hole_score, submit_playing_group, and any future writer) in one
-- place, and it can't be bypassed from the client/API.
--
-- Rule:
--   * Open on the round's date and after (compared in the league's local tz).
--   * Rounds with no date are always open (unscheduled).
--   * Admins (admins table) are exempt — pre-entry / corrections.
--   * Service/server context (auth.uid() IS NULL — migrations, admin scripts)
--     is exempt so back-office writes aren't blocked.
--
-- Note: "admin mode" is a client toggle the server can't see, so the server
-- exempts the admin ROLE; the clients keep the admin-mode nuance in their UI.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.enforce_tournament_scoring_window()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_round_date date;
BEGIN
  IF NEW.round_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT r.date INTO v_round_date
    FROM public.tournament_rounds r
   WHERE r.id = NEW.round_id;

  -- Unscheduled or already open (session date reached).
  IF v_round_date IS NULL
     OR v_round_date <= (now() AT TIME ZONE 'America/Los_Angeles')::date THEN
    RETURN NEW;
  END IF;

  -- Trusted server/service context (no JWT) — e.g. migrations, admin scripts.
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  -- Admin role is exempt (client enforces the admin-mode part of the rule).
  IF EXISTS (
    SELECT 1
      FROM public.player_auth_mappings pam
      JOIN public.admins a ON a.player_id = pam.player_id
     WHERE pam.auth_user_id = auth.uid()
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Scoring for this session opens on %', v_round_date
    USING ERRCODE = 'check_violation';
END;
$$;

DROP TRIGGER IF EXISTS trg_tournament_scoring_window ON public.tournament_scores;
CREATE TRIGGER trg_tournament_scoring_window
  BEFORE INSERT OR UPDATE ON public.tournament_scores
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_tournament_scoring_window();
