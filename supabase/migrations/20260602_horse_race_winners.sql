-- =============================================================================
-- Horse Race: winners_count + auto-advance RPC
--
-- winners_count  how many teams from this round advance to the next session
-- hr_advance_session_winners  creates a new round in the next session and
--   assigns all teams marked advanced=true from a given session into it.
-- =============================================================================

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Add winners_count column
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.tournament_rounds
  ADD COLUMN IF NOT EXISTS winners_count integer;

COMMENT ON COLUMN public.tournament_rounds.winners_count IS
  'Horse race: how many teams from this round advance to the next session. NULL = admin picks manually.';

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Update hr_create_round / hr_update_round to accept winners_count
-- ─────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.hr_create_round(
  p_tournament_id  uuid,
  p_session_number integer,
  p_date           date,
  p_hole_numbers   integer[]  DEFAULT NULL,
  p_course_id      uuid       DEFAULT NULL,
  p_name           text       DEFAULT NULL,
  p_winners_count  integer    DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_round_number integer;
  v_round_id     uuid;
BEGIN
  PERFORM _hr_require_admin();

  SELECT COALESCE(MAX(round_number), 0) + 1
    INTO v_round_number
    FROM tournament_rounds
   WHERE tournament_id = p_tournament_id;

  INSERT INTO tournament_rounds (
    tournament_id, round_number, num_holes, date,
    session_number, hole_numbers, course_id, name, winners_count
  ) VALUES (
    p_tournament_id,
    v_round_number,
    9,
    p_date,
    p_session_number,
    p_hole_numbers,
    p_course_id,
    p_name,
    p_winners_count
  )
  RETURNING id INTO v_round_id;

  RETURN jsonb_build_object('id', v_round_id, 'round_number', v_round_number);
END;
$$;

GRANT EXECUTE ON FUNCTION public.hr_create_round(uuid, integer, date, integer[], uuid, text, integer) TO authenticated;


CREATE OR REPLACE FUNCTION public.hr_update_round(
  p_round_id       uuid,
  p_session_number integer  DEFAULT NULL,
  p_date           date     DEFAULT NULL,
  p_hole_numbers   integer[] DEFAULT NULL,
  p_course_id      uuid     DEFAULT NULL,
  p_name           text     DEFAULT NULL,
  p_clear_session  boolean  DEFAULT false,
  p_clear_holes    boolean  DEFAULT false,
  p_clear_course   boolean  DEFAULT false,
  p_clear_name     boolean  DEFAULT false,
  p_winners_count  integer  DEFAULT NULL,
  p_clear_winners  boolean  DEFAULT false
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM _hr_require_admin();

  UPDATE tournament_rounds SET
    session_number = CASE WHEN p_clear_session THEN NULL ELSE COALESCE(p_session_number, session_number) END,
    date           = COALESCE(p_date, date),
    hole_numbers   = CASE WHEN p_clear_holes   THEN NULL ELSE COALESCE(p_hole_numbers, hole_numbers) END,
    num_holes      = CASE
                       WHEN p_clear_holes THEN num_holes
                       WHEN p_hole_numbers IS NOT NULL THEN array_length(p_hole_numbers, 1)
                       ELSE num_holes
                     END,
    course_id      = CASE WHEN p_clear_course  THEN NULL ELSE COALESCE(p_course_id, course_id) END,
    name           = CASE WHEN p_clear_name    THEN NULL ELSE COALESCE(p_name, name) END,
    winners_count  = CASE WHEN p_clear_winners THEN NULL ELSE COALESCE(p_winners_count, winners_count) END
  WHERE id = p_round_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.hr_update_round(uuid, integer, date, integer[], uuid, text, boolean, boolean, boolean, boolean, integer, boolean) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────────
-- 3. hr_advance_session_winners
--    Collects all teams marked advanced=true from rounds in p_session_number,
--    creates one new round in (p_session_number + 1) with those teams, and
--    returns the new round id.
-- ─────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.hr_advance_session_winners(
  p_tournament_id  uuid,
  p_session_number integer,
  p_hole_numbers   integer[]  DEFAULT NULL,
  p_date           date       DEFAULT NULL,
  p_name           text       DEFAULT NULL,
  p_winners_count  integer    DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_winner_ids    uuid[];
  v_round_number  integer;
  v_new_round_id  uuid;
  v_next_session  integer := p_session_number + 1;
  v_date          date;
BEGIN
  PERFORM _hr_require_admin();

  -- Collect distinct team_ids marked advanced=true in the given session
  SELECT ARRAY_AGG(DISTINCT rt.team_id)
    INTO v_winner_ids
    FROM tournament_round_teams rt
    JOIN tournament_rounds r ON r.id = rt.round_id
   WHERE r.tournament_id = p_tournament_id
     AND r.session_number = p_session_number
     AND rt.advanced = true;

  IF v_winner_ids IS NULL OR array_length(v_winner_ids, 1) = 0 THEN
    RAISE EXCEPTION 'No teams marked as advanced in session %', p_session_number;
  END IF;

  -- Pick a date: provided > tournament start_date > today
  SELECT COALESCE(p_date, t.start_date, CURRENT_DATE)
    INTO v_date
    FROM tournaments t
   WHERE t.id = p_tournament_id;

  -- Next round number
  SELECT COALESCE(MAX(round_number), 0) + 1
    INTO v_round_number
    FROM tournament_rounds
   WHERE tournament_id = p_tournament_id;

  -- Create the new round in the next session
  INSERT INTO tournament_rounds (
    tournament_id, round_number, num_holes, date,
    session_number, hole_numbers, name, winners_count
  ) VALUES (
    p_tournament_id,
    v_round_number,
    9,
    v_date,
    v_next_session,
    p_hole_numbers,
    p_name,
    p_winners_count
  )
  RETURNING id INTO v_new_round_id;

  -- Assign winners into the new round
  INSERT INTO tournament_round_teams (round_id, team_id)
  SELECT v_new_round_id, unnest(v_winner_ids);

  RETURN jsonb_build_object(
    'round_id',      v_new_round_id,
    'round_number',  v_round_number,
    'session_number', v_next_session,
    'team_count',    array_length(v_winner_ids, 1)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.hr_advance_session_winners(uuid, integer, integer[], date, text, integer) TO authenticated;
