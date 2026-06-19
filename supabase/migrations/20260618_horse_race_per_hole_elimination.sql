-- =============================================================================
-- Horse Race: per-hole elimination + finishing-position ranking
--
-- The 20260601 migration models advancement per (round, team) — one boolean
-- per team for the whole round. This works for multi-round brackets where
-- all teams play all holes in a round and then survivors flow forward.
--
-- The classic single-round horse race needs finer granularity:
--   * Hole-by-hole elimination — admin eliminates teams as each hole is
--     scored, with optional tiebreaker notes.
--   * Final 1st/2nd/3rd ranking — the survivors after the last hole get
--     explicit podium positions.
--
-- This migration adds:
--   * tournament_round_teams.eliminated_at_hole  — hole_number where the
--     team was eliminated (NULL = still in or finished).
--   * tournament_round_teams.finishing_position  — 1 / 2 / 3 / … for teams
--     that survived to the end (NULL = eliminated or undecided).
--
-- Plus two RPCs that wrap the per-(round, team) update so admins don't have
-- to know to also flip `advanced` / `eliminated_at_round` in tandem.
--
-- Idempotent — safe to re-run.
-- =============================================================================

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. New columns on tournament_round_teams
-- ─────────────────────────────────────────────────────────────────────────────

ALTER TABLE public.tournament_round_teams
  ADD COLUMN IF NOT EXISTS eliminated_at_hole  integer,
  ADD COLUMN IF NOT EXISTS finishing_position  integer;

COMMENT ON COLUMN public.tournament_round_teams.eliminated_at_hole IS
  'Horse race: hole_number where this team was eliminated. NULL = still in or finished the round.';
COMMENT ON COLUMN public.tournament_round_teams.finishing_position IS
  'Horse race: final finishing rank (1 = winner, 2 = runner-up, …) for teams that survived to the end. NULL = eliminated or unset.';

-- Both columns should be positive integers when set. Use IS NULL OR > 0 so
-- existing rows (NULL) pass.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'tournament_round_teams_eliminated_at_hole_check'
       AND conrelid = 'public.tournament_round_teams'::regclass
  ) THEN
    ALTER TABLE public.tournament_round_teams
      ADD CONSTRAINT tournament_round_teams_eliminated_at_hole_check
      CHECK (eliminated_at_hole IS NULL OR eliminated_at_hole BETWEEN 1 AND 18);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'tournament_round_teams_finishing_position_check'
       AND conrelid = 'public.tournament_round_teams'::regclass
  ) THEN
    ALTER TABLE public.tournament_round_teams
      ADD CONSTRAINT tournament_round_teams_finishing_position_check
      CHECK (finishing_position IS NULL OR finishing_position >= 1);
  END IF;
END $$;


-- ─────────────────────────────────────────────────────────────────────────────
-- 2. hr_set_team_hole_elimination
--    Mark a team as eliminated at a specific hole. Also flips the existing
--    round-level `advanced`/`eliminated_at_round` so the older bracket UI and
--    the auto-advance RPC stay consistent.
-- ─────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.hr_set_team_hole_elimination(
  p_round_id    uuid,
  p_team_id     uuid,
  p_hole_number integer,    -- NULL clears the elimination (team returns to "still in")
  p_notes       text DEFAULT NULL
)
RETURNS public.tournament_round_teams
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row           public.tournament_round_teams;
  v_round_number  integer;
BEGIN
  PERFORM public._hr_require_admin();

  SELECT round_number INTO v_round_number
    FROM public.tournament_rounds
   WHERE id = p_round_id;

  IF v_round_number IS NULL THEN
    RAISE EXCEPTION 'Round not found: %', p_round_id;
  END IF;

  IF p_hole_number IS NOT NULL AND (p_hole_number < 1 OR p_hole_number > 18) THEN
    RAISE EXCEPTION 'hole_number must be between 1 and 18';
  END IF;

  UPDATE public.tournament_round_teams
     SET eliminated_at_hole  = p_hole_number,
         advanced            = CASE WHEN p_hole_number IS NULL THEN NULL ELSE FALSE END,
         eliminated_at_round = CASE WHEN p_hole_number IS NULL THEN NULL ELSE v_round_number END,
         finishing_position  = CASE WHEN p_hole_number IS NULL THEN finishing_position ELSE NULL END,
         advancement_notes   = COALESCE(NULLIF(trim(p_notes), ''), advancement_notes)
   WHERE round_id = p_round_id
     AND team_id  = p_team_id
   RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Team % is not in round %', p_team_id, p_round_id;
  END IF;

  RETURN v_row;
END;
$$;

GRANT EXECUTE ON FUNCTION public.hr_set_team_hole_elimination(uuid, uuid, integer, text)
  TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────────
-- 3. hr_set_team_finishing_position
--    Pin a team to 1st / 2nd / 3rd / … at the end of the round. Sets
--    `advanced=true` so the existing auto-advance RPC will still pick this
--    team up if a next session is generated.
--    Pass p_position = NULL to clear.
-- ─────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.hr_set_team_finishing_position(
  p_round_id uuid,
  p_team_id  uuid,
  p_position integer,    -- NULL clears the position
  p_notes    text DEFAULT NULL
)
RETURNS public.tournament_round_teams
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.tournament_round_teams;
BEGIN
  PERFORM public._hr_require_admin();

  IF p_position IS NOT NULL AND p_position < 1 THEN
    RAISE EXCEPTION 'finishing_position must be >= 1';
  END IF;

  UPDATE public.tournament_round_teams
     SET finishing_position  = p_position,
         advanced            = CASE WHEN p_position IS NULL THEN advanced ELSE TRUE END,
         eliminated_at_hole  = CASE WHEN p_position IS NULL THEN eliminated_at_hole ELSE NULL END,
         eliminated_at_round = CASE WHEN p_position IS NULL THEN eliminated_at_round ELSE NULL END,
         advancement_notes   = COALESCE(NULLIF(trim(p_notes), ''), advancement_notes)
   WHERE round_id = p_round_id
     AND team_id  = p_team_id
   RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Team % is not in round %', p_team_id, p_round_id;
  END IF;

  RETURN v_row;
END;
$$;

GRANT EXECUTE ON FUNCTION public.hr_set_team_finishing_position(uuid, uuid, integer, text)
  TO authenticated;
