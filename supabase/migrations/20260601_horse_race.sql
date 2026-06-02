-- =============================================================================
-- Horse Race Tournament — full feature migration
--
-- Adds everything needed for the bracket-style elimination tournament format:
--   1. Enum / CHECK widening on tournaments
--   2. Schema additions on existing tournament tables (round subsets, advancement)
--   3. New horse_race_scores table for team-level gross scoring
--   4. Shared _hr_require_admin() helper
--   5. Team management RPCs   (hr_create/rename/delete_team, hr_set_player_team)
--   6. Round management RPCs  (hr_create/update/delete_round, hr_set_round_teams)
--   7. Scoring + advancement RPCs (hr_upsert_team_score, hr_set_team_advancement)
--
-- All RPCs gate on is_admin() — non-admins get an exception. Direct
-- table writes from the browser are blocked by RLS; everything for the
-- horse race admin UI goes through these functions.
--
-- Idempotent — safe to re-run.
-- =============================================================================


-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Enum / CHECK widening on tournaments
-- ─────────────────────────────────────────────────────────────────────────────

ALTER TABLE public.tournaments
  DROP CONSTRAINT IF EXISTS tournaments_scoring_type_check;

ALTER TABLE public.tournaments
  ADD CONSTRAINT tournaments_scoring_type_check
  CHECK (scoring_type = ANY (ARRAY[
    'net',
    'gross',
    'best_ball_2',
    'best_ball_4',
    'scramble_2',
    'scramble_4',
    'scramble_6',
    'step_away_scramble',
    'stableford_2',
    'stableford_4',
    'best_3_of_4_net',
    'horse_race'
  ]::text[]));

ALTER TYPE public.tournament_format_subtype ADD VALUE IF NOT EXISTS 'horse_race';


-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Schema additions on existing tournament tables
-- ─────────────────────────────────────────────────────────────────────────────

-- tournament_rounds: which specific holes this round covers, and session grouping
ALTER TABLE public.tournament_rounds
  ADD COLUMN IF NOT EXISTS hole_numbers   integer[],
  ADD COLUMN IF NOT EXISTS session_number integer;

COMMENT ON COLUMN public.tournament_rounds.hole_numbers IS
  'Subset of holes played in this round (e.g. {14,15}). NULL means full round (1-18).';
COMMENT ON COLUMN public.tournament_rounds.session_number IS
  'Horse race: groups rounds that play simultaneously. Survivors flow to the next session.';

CREATE INDEX IF NOT EXISTS tournament_rounds_session_idx
  ON public.tournament_rounds (tournament_id, session_number, round_number);

-- tournament_round_teams: per-round advancement state
ALTER TABLE public.tournament_round_teams
  ADD COLUMN IF NOT EXISTS advanced            boolean,
  ADD COLUMN IF NOT EXISTS eliminated_at_round integer,
  ADD COLUMN IF NOT EXISTS advancement_notes   text;

COMMENT ON COLUMN public.tournament_round_teams.advanced IS
  'Horse race: TRUE = team moves to next round, FALSE = eliminated, NULL = pending.';
COMMENT ON COLUMN public.tournament_round_teams.eliminated_at_round IS
  'Horse race: round_number where this team was eliminated. NULL if still in or won.';
COMMENT ON COLUMN public.tournament_round_teams.advancement_notes IS
  'Optional admin notes (e.g. "won chip-off" or "tied broken by lowest hole 14").';

-- tournaments: horse-race config flags
ALTER TABLE public.tournaments
  ADD COLUMN IF NOT EXISTS apply_handicap boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.tournaments.apply_handicap IS
  'Horse race (and future formats): whether to apply handicap strokes to scoring.';


-- ─────────────────────────────────────────────────────────────────────────────
-- 3. horse_race_scores — team-level gross scoring
-- ─────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.horse_race_scores (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id uuid        NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  round_id      uuid        NOT NULL REFERENCES public.tournament_rounds(id) ON DELETE CASCADE,
  team_id       uuid        NOT NULL REFERENCES public.tournament_teams(id) ON DELETE CASCADE,
  hole_scores   jsonb       NOT NULL DEFAULT '{}'::jsonb,
  gross_total   integer,
  net_total     integer,
  notes         text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (round_id, team_id)
);

CREATE INDEX IF NOT EXISTS horse_race_scores_tournament_idx
  ON public.horse_race_scores (tournament_id);
CREATE INDEX IF NOT EXISTS horse_race_scores_round_idx
  ON public.horse_race_scores (round_id);

COMMENT ON TABLE public.horse_race_scores IS
  'Team-level gross scores for horse race tournaments. One row per (round, team).';
COMMENT ON COLUMN public.horse_race_scores.hole_scores IS
  'jsonb map of hole_number (as string) → strokes. e.g. {"14": 4, "15": 3}.';
COMMENT ON COLUMN public.horse_race_scores.gross_total IS
  'Denormalized sum of hole_scores values. Maintained by hr_upsert_team_score.';


-- ─────────────────────────────────────────────────────────────────────────────
-- 4. Shared admin helper
-- ─────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public._hr_require_admin()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_player_id uuid;
  v_is_admin         boolean := false;
BEGIN
  SELECT player_id INTO v_caller_player_id
  FROM public.player_auth_mappings
  WHERE auth_user_id = auth.uid()
  LIMIT 1;

  IF v_caller_player_id IS NOT NULL THEN
    SELECT public.is_admin(v_caller_player_id) INTO v_is_admin;
  END IF;

  IF NOT v_is_admin THEN
    RAISE EXCEPTION 'Only admins can manage horse race data';
  END IF;
END;
$$;


-- ─────────────────────────────────────────────────────────────────────────────
-- 5. Team management RPCs
-- ─────────────────────────────────────────────────────────────────────────────

-- hr_create_team — create an empty team under a tournament
CREATE OR REPLACE FUNCTION public.hr_create_team(
  p_tournament_id uuid,
  p_name          text
)
RETURNS public.tournament_teams
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_team public.tournament_teams;
  v_name text := NULLIF(trim(p_name), '');
BEGIN
  PERFORM public._hr_require_admin();

  IF v_name IS NULL THEN
    RAISE EXCEPTION 'Team name is required';
  END IF;

  INSERT INTO public.tournament_teams (tournament_id, name)
  VALUES (p_tournament_id, v_name)
  RETURNING * INTO v_team;

  RETURN v_team;
END;
$$;

GRANT EXECUTE ON FUNCTION public.hr_create_team(uuid, text) TO authenticated;


-- hr_rename_team — rename an existing team
CREATE OR REPLACE FUNCTION public.hr_rename_team(
  p_team_id uuid,
  p_name    text
)
RETURNS public.tournament_teams
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_team public.tournament_teams;
  v_name text := NULLIF(trim(p_name), '');
BEGIN
  PERFORM public._hr_require_admin();

  IF v_name IS NULL THEN
    RAISE EXCEPTION 'Team name is required';
  END IF;

  UPDATE public.tournament_teams
  SET name       = v_name,
      updated_at = now()
  WHERE id = p_team_id
  RETURNING * INTO v_team;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Team not found: %', p_team_id;
  END IF;

  RETURN v_team;
END;
$$;

GRANT EXECUTE ON FUNCTION public.hr_rename_team(uuid, text) TO authenticated;


-- hr_delete_team — delete a team. FK on tournament_players.team_id is
-- ON DELETE SET NULL, so members move back to unassigned automatically.
CREATE OR REPLACE FUNCTION public.hr_delete_team(
  p_team_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public._hr_require_admin();

  DELETE FROM public.tournament_teams WHERE id = p_team_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Team not found: %', p_team_id;
  END IF;

  RETURN jsonb_build_object('success', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.hr_delete_team(uuid) TO authenticated;


-- hr_set_player_team — assign a tournament_player to a team (or NULL to
-- unassign). Verifies the team and player belong to the same tournament.
CREATE OR REPLACE FUNCTION public.hr_set_player_team(
  p_tournament_player_id uuid,
  p_team_id              uuid   -- nullable: pass NULL to unassign
)
RETURNS public.tournament_players
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_player_tid uuid;
  v_team_tid   uuid;
  v_row        public.tournament_players;
BEGIN
  PERFORM public._hr_require_admin();

  SELECT tournament_id INTO v_player_tid
  FROM public.tournament_players
  WHERE id = p_tournament_player_id;

  IF v_player_tid IS NULL THEN
    RAISE EXCEPTION 'Tournament player not found: %', p_tournament_player_id;
  END IF;

  IF p_team_id IS NOT NULL THEN
    SELECT tournament_id INTO v_team_tid
    FROM public.tournament_teams
    WHERE id = p_team_id;

    IF v_team_tid IS NULL THEN
      RAISE EXCEPTION 'Team not found: %', p_team_id;
    END IF;

    IF v_team_tid <> v_player_tid THEN
      RAISE EXCEPTION 'Team and player belong to different tournaments';
    END IF;
  END IF;

  UPDATE public.tournament_players
  SET team_id    = p_team_id,
      updated_at = now()
  WHERE id = p_tournament_player_id
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

GRANT EXECUTE ON FUNCTION public.hr_set_player_team(uuid, uuid) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────────
-- 6. Round management RPCs
-- ─────────────────────────────────────────────────────────────────────────────

-- hr_create_round — auto-picks round_number = max + 1 within tournament.
-- num_holes defaults to 9 to satisfy the existing CHECK (9 or 18); the actual
-- subset is stored in hole_numbers.
CREATE OR REPLACE FUNCTION public.hr_create_round(
  p_tournament_id  uuid,
  p_session_number integer   DEFAULT NULL,
  p_date           date      DEFAULT CURRENT_DATE,
  p_hole_numbers   integer[] DEFAULT NULL,
  p_course_id      uuid      DEFAULT NULL,
  p_name           text      DEFAULT NULL
)
RETURNS public.tournament_rounds
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_round   public.tournament_rounds;
  v_next_no integer;
BEGIN
  PERFORM public._hr_require_admin();

  SELECT COALESCE(MAX(round_number), 0) + 1
  INTO v_next_no
  FROM public.tournament_rounds
  WHERE tournament_id = p_tournament_id;

  INSERT INTO public.tournament_rounds (
    tournament_id, round_number, session_number, date,
    hole_numbers, course_id, name, num_holes
  )
  VALUES (
    p_tournament_id, v_next_no, p_session_number, p_date,
    p_hole_numbers, p_course_id, NULLIF(trim(COALESCE(p_name, '')), ''), 9
  )
  RETURNING * INTO v_round;

  RETURN v_round;
END;
$$;

GRANT EXECUTE ON FUNCTION public.hr_create_round(uuid, integer, date, integer[], uuid, text)
  TO authenticated;


-- hr_update_round — partial update; p_clear_* booleans let you set columns to NULL
CREATE OR REPLACE FUNCTION public.hr_update_round(
  p_round_id       uuid,
  p_session_number integer   DEFAULT NULL,
  p_date           date      DEFAULT NULL,
  p_hole_numbers   integer[] DEFAULT NULL,
  p_course_id      uuid      DEFAULT NULL,
  p_name           text      DEFAULT NULL,
  p_clear_session  boolean   DEFAULT false,
  p_clear_holes    boolean   DEFAULT false,
  p_clear_course   boolean   DEFAULT false,
  p_clear_name     boolean   DEFAULT false
)
RETURNS public.tournament_rounds
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_round public.tournament_rounds;
BEGIN
  PERFORM public._hr_require_admin();

  UPDATE public.tournament_rounds
  SET
    session_number = CASE
      WHEN p_clear_session THEN NULL
      WHEN p_session_number IS NOT NULL THEN p_session_number
      ELSE session_number
    END,
    date = COALESCE(p_date, date),
    hole_numbers = CASE
      WHEN p_clear_holes THEN NULL
      WHEN p_hole_numbers IS NOT NULL THEN p_hole_numbers
      ELSE hole_numbers
    END,
    course_id = CASE
      WHEN p_clear_course THEN NULL
      WHEN p_course_id IS NOT NULL THEN p_course_id
      ELSE course_id
    END,
    name = CASE
      WHEN p_clear_name THEN NULL
      WHEN p_name IS NOT NULL THEN NULLIF(trim(p_name), '')
      ELSE name
    END,
    updated_at = now()
  WHERE id = p_round_id
  RETURNING * INTO v_round;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Round not found: %', p_round_id;
  END IF;

  RETURN v_round;
END;
$$;

GRANT EXECUTE ON FUNCTION public.hr_update_round(
  uuid, integer, date, integer[], uuid, text, boolean, boolean, boolean, boolean
) TO authenticated;


-- hr_delete_round — cascade removes tournament_round_teams + horse_race_scores via FK
CREATE OR REPLACE FUNCTION public.hr_delete_round(
  p_round_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public._hr_require_admin();

  DELETE FROM public.tournament_rounds WHERE id = p_round_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Round not found: %', p_round_id;
  END IF;

  RETURN jsonb_build_object('success', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.hr_delete_round(uuid) TO authenticated;


-- hr_set_round_teams — bulk-replace the set of teams in a round.
-- Verifies every team belongs to the same tournament as the round.
-- Preserves advancement / tee_time on teams that survive both sets (unique
-- key on round_id + team_id + ON CONFLICT DO NOTHING).
CREATE OR REPLACE FUNCTION public.hr_set_round_teams(
  p_round_id uuid,
  p_team_ids uuid[]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tournament_id uuid;
  v_bad_count     integer;
BEGIN
  PERFORM public._hr_require_admin();

  SELECT tournament_id INTO v_tournament_id
  FROM public.tournament_rounds
  WHERE id = p_round_id;

  IF v_tournament_id IS NULL THEN
    RAISE EXCEPTION 'Round not found: %', p_round_id;
  END IF;

  IF p_team_ids IS NULL THEN
    p_team_ids := ARRAY[]::uuid[];
  END IF;

  SELECT count(*) INTO v_bad_count
  FROM unnest(p_team_ids) AS tid
  LEFT JOIN public.tournament_teams t ON t.id = tid
  WHERE t.id IS NULL OR t.tournament_id <> v_tournament_id;

  IF v_bad_count > 0 THEN
    RAISE EXCEPTION 'One or more teams are missing or belong to a different tournament';
  END IF;

  DELETE FROM public.tournament_round_teams
  WHERE round_id = p_round_id
    AND NOT (team_id = ANY (p_team_ids));

  INSERT INTO public.tournament_round_teams (round_id, team_id)
  SELECT p_round_id, tid
  FROM unnest(p_team_ids) AS tid
  ON CONFLICT (round_id, team_id) DO NOTHING;

  RETURN jsonb_build_object('success', true, 'team_count', array_length(p_team_ids, 1));
END;
$$;

GRANT EXECUTE ON FUNCTION public.hr_set_round_teams(uuid, uuid[]) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────────
-- 7. Scoring + advancement RPCs
-- ─────────────────────────────────────────────────────────────────────────────

-- hr_upsert_team_score — upserts a (round, team) score row.
-- Sums hole_scores integer values into gross_total (mirrors the JS helper).
CREATE OR REPLACE FUNCTION public.hr_upsert_team_score(
  p_round_id    uuid,
  p_team_id     uuid,
  p_hole_scores jsonb,
  p_notes       text DEFAULT NULL
)
RETURNS public.horse_race_scores
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tournament_id uuid;
  v_team_tid      uuid;
  v_gross         integer;
  v_row           public.horse_race_scores;
BEGIN
  PERFORM public._hr_require_admin();

  SELECT tournament_id INTO v_tournament_id
  FROM public.tournament_rounds
  WHERE id = p_round_id;

  IF v_tournament_id IS NULL THEN
    RAISE EXCEPTION 'Round not found: %', p_round_id;
  END IF;

  SELECT tournament_id INTO v_team_tid
  FROM public.tournament_teams
  WHERE id = p_team_id;

  IF v_team_tid IS NULL THEN
    RAISE EXCEPTION 'Team not found: %', p_team_id;
  END IF;

  IF v_team_tid <> v_tournament_id THEN
    RAISE EXCEPTION 'Round and team belong to different tournaments';
  END IF;

  SELECT COALESCE(SUM((value)::integer), 0)
  INTO v_gross
  FROM jsonb_each_text(COALESCE(p_hole_scores, '{}'::jsonb))
  WHERE value ~ '^-?[0-9]+$';

  INSERT INTO public.horse_race_scores (
    tournament_id, round_id, team_id, hole_scores, gross_total, notes
  )
  VALUES (
    v_tournament_id, p_round_id, p_team_id,
    COALESCE(p_hole_scores, '{}'::jsonb), v_gross, p_notes
  )
  ON CONFLICT (round_id, team_id) DO UPDATE
  SET hole_scores = EXCLUDED.hole_scores,
      gross_total = EXCLUDED.gross_total,
      notes       = EXCLUDED.notes,
      updated_at  = now()
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

GRANT EXECUTE ON FUNCTION public.hr_upsert_team_score(uuid, uuid, jsonb, text)
  TO authenticated;


-- hr_set_team_advancement — updates tournament_round_teams.advanced and
-- friends for a (round, team) pair. Pass advanced = NULL to reset to pending.
CREATE OR REPLACE FUNCTION public.hr_set_team_advancement(
  p_round_id uuid,
  p_team_id  uuid,
  p_advanced boolean,
  p_notes    text DEFAULT NULL
)
RETURNS public.tournament_round_teams
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row          public.tournament_round_teams;
  v_round_number integer;
BEGIN
  PERFORM public._hr_require_admin();

  SELECT round_number INTO v_round_number
  FROM public.tournament_rounds
  WHERE id = p_round_id;

  IF v_round_number IS NULL THEN
    RAISE EXCEPTION 'Round not found: %', p_round_id;
  END IF;

  UPDATE public.tournament_round_teams
  SET advanced            = p_advanced,
      eliminated_at_round = CASE WHEN p_advanced IS FALSE THEN v_round_number ELSE NULL END,
      advancement_notes   = NULLIF(trim(COALESCE(p_notes, '')), '')
  WHERE round_id = p_round_id
    AND team_id  = p_team_id
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Team % is not in round %', p_team_id, p_round_id;
  END IF;

  RETURN v_row;
END;
$$;

GRANT EXECUTE ON FUNCTION public.hr_set_team_advancement(uuid, uuid, boolean, text)
  TO authenticated;
