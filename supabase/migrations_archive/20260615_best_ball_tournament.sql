-- =============================================================================
-- 2-Man Best Ball Tournament Support
--
-- Adds:
--   1. best_ball_team_id column on tournament_players (legacy, kept for compat)
--   2. tee_id column on tournament_players (player's tee set for handicap calc)
--   3. admin_generate_best_ball_pairings RPC - zipper sort (high+low = team 1)
--   4. get_best_ball_leaderboard RPC - uses tournament_teams (team_id UUID)
--      rather than best_ball_team_id integer — Roster & Teams is source of truth
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Add best_ball_team_id to tournament_players
--    Simple integer (1, 2, 3...) identifying which best ball team the player
--    is on within the tournament. NULL = not yet paired.
-- ---------------------------------------------------------------------------
ALTER TABLE public.tournament_players
  ADD COLUMN IF NOT EXISTS best_ball_team_id integer;

COMMENT ON COLUMN public.tournament_players.best_ball_team_id IS
  'Best ball team number within this tournament (1-based). Partners share the same value.';

-- ---------------------------------------------------------------------------
-- 2. Add tee_id to tournament_players
--    Player's tee set in this tournament. Used for course handicap calculation
--    in get_best_ball_leaderboard and PlayingGroupScorecard.
-- ---------------------------------------------------------------------------
ALTER TABLE public.tournament_players
  ADD COLUMN IF NOT EXISTS tee_id uuid REFERENCES public.tees(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.tournament_players.tee_id IS
  'The tee set this player plays from in this tournament. Used for course handicap calculation.';

-- ---------------------------------------------------------------------------
-- 3. admin_generate_best_ball_pairings
--
-- Zipper algorithm: sort all players by index_override ASC, then pair
-- position 1 (lowest) with position N (highest), 2 with N-1, etc.
-- If odd number of players, the middle player gets their own team number
-- (team of 1 - admin can reassign manually).
--
-- Parameters:
--   p_tournament_id  - tournament to pair
--   p_round_id       - optional: only pair players enrolled in a specific round
--                      (NULL = pair all tournament_players)
--   p_overwrite      - if false, skip players already assigned (default false)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_generate_best_ball_pairings(
  p_tournament_id uuid,
  p_round_id      uuid    DEFAULT NULL,
  p_overwrite     boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_player_id uuid;
  v_is_admin         boolean := false;
  v_players          uuid[];
  v_count            integer;
  v_low_idx          integer;
  v_high_idx         integer;
  v_team_num         integer := 1;
BEGIN
  -- Auth check
  SELECT player_id INTO v_caller_player_id
  FROM public.player_auth_mappings WHERE auth_user_id = auth.uid() LIMIT 1;
  IF v_caller_player_id IS NOT NULL THEN
    SELECT public.is_admin(v_caller_player_id) INTO v_is_admin;
  END IF;
  IF NOT v_is_admin THEN
    RETURN jsonb_build_object('success', false, 'error', 'Admin only');
  END IF;

  -- Clear existing pairings if overwrite requested
  IF p_overwrite THEN
    UPDATE public.tournament_players
    SET best_ball_team_id = NULL
    WHERE tournament_id = p_tournament_id;
  END IF;

  -- Collect player IDs sorted by index_override ASC (nulls last)
  SELECT ARRAY(
    SELECT tp.player_id
    FROM public.tournament_players tp
    WHERE tp.tournament_id = p_tournament_id
      AND (p_round_id IS NULL OR EXISTS (
            SELECT 1 FROM public.tournament_playing_group_players pgp
            JOIN public.tournament_playing_groups pg ON pg.id = pgp.group_id
            WHERE pgp.player_id = tp.player_id AND pg.round_id = p_round_id
          ))
      AND (p_overwrite OR tp.best_ball_team_id IS NULL)
    ORDER BY COALESCE(tp.index_override, 99) ASC, tp.created_at ASC
  ) INTO v_players;

  v_count := array_length(v_players, 1);

  IF v_count IS NULL OR v_count = 0 THEN
    RETURN jsonb_build_object('success', true, 'teams_created', 0, 'message', 'No unpaired players found');
  END IF;

  -- Zipper: low pointer from front, high pointer from back
  v_low_idx  := 1;
  v_high_idx := v_count;

  WHILE v_low_idx <= v_high_idx LOOP
    IF v_low_idx = v_high_idx THEN
      -- Odd player out - gets their own team number (team of 1)
      UPDATE public.tournament_players
      SET best_ball_team_id = v_team_num
      WHERE tournament_id = p_tournament_id AND player_id = v_players[v_low_idx];
      v_team_num := v_team_num + 1;
      EXIT;
    ELSE
      -- Pair lowest available with highest available
      UPDATE public.tournament_players
      SET best_ball_team_id = v_team_num
      WHERE tournament_id = p_tournament_id
        AND player_id = ANY(ARRAY[v_players[v_low_idx], v_players[v_high_idx]]);
      v_team_num := v_team_num + 1;
      v_low_idx  := v_low_idx  + 1;
      v_high_idx := v_high_idx - 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'success', true,
    'teams_created', v_team_num - 1,
    'players_paired', v_count
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_generate_best_ball_pairings(uuid, uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_generate_best_ball_pairings(uuid, uuid, boolean) TO service_role;

-- ---------------------------------------------------------------------------
-- 4. get_best_ball_leaderboard
--
-- Returns team standings + individual scores.
-- Uses tournament_teams (team_id UUID) as source of truth — teams are managed
-- under Roster & Teams, not the legacy best_ball_team_id integer.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_best_ball_leaderboard(
  p_tournament_id uuid,
  p_round_id      uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_round_id   uuid;
  v_course_id  uuid;
  v_result     jsonb;
BEGIN
  IF p_round_id IS NOT NULL THEN
    v_round_id := p_round_id;
  ELSE
    SELECT id INTO v_round_id
    FROM public.tournament_rounds
    WHERE tournament_id = p_tournament_id
    ORDER BY round_number DESC
    LIMIT 1;
  END IF;

  IF v_round_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'No rounds found for tournament');
  END IF;

  -- Prefer round-level course, fall back to tournament-level
  SELECT COALESCE(tr.course_id, t.course_id)
    INTO v_course_id
  FROM public.tournament_rounds tr
  JOIN public.tournaments t ON t.id = tr.tournament_id
  WHERE tr.id = v_round_id;

  WITH player_info AS (
    SELECT
      tp.player_id,
      tp.team_id,
      tt.name  AS team_name,
      tp.index_override,
      tp.tee_id,
      t.slope,
      t.rating,
      t.par_total,
      -- Step 1: full course handicap from index
      -- SAPS indexes are 9-hole; double to 18-hole for best ball calculation.
      ROUND(
        (COALESCE(tp.index_override, 0) * 2 * COALESCE(t.slope, 113)) / 113.0
        + (COALESCE(t.rating, 72) - COALESCE(t.par_total, 72))
      )::integer AS full_course_handicap,
      -- Step 2: 85% allowance applied to course handicap (USGA 2-person best ball)
      ROUND(
        ROUND(
          (COALESCE(tp.index_override, 0) * 2 * COALESCE(t.slope, 113)) / 113.0
          + (COALESCE(t.rating, 72) - COALESCE(t.par_total, 72))
        ) * 0.85
      )::integer AS course_handicap
    FROM public.tournament_players tp
    JOIN public.tournament_teams tt ON tt.id = tp.team_id
    LEFT JOIN public.tees t ON t.id = tp.tee_id
    WHERE tp.tournament_id = p_tournament_id
      AND tp.team_id IS NOT NULL
      AND tp.is_active = true
  ),
  player_names AS (
    SELECT id AS player_id, name AS player_name
    FROM public.players
    WHERE id IN (SELECT player_id FROM player_info)
  ),
  hole_scores AS (
    SELECT
      ts.player_id,
      ts.hole_number,
      ts.score AS gross_score,
      cd.par,
      cd.stroke_index,
      pi.course_handicap,
      pi.team_id,
      -- USGA stroke allocation: base strokes every hole, extra on lowest-SI holes
      -- stroke_index 1 = hardest hole (gets stroke first), 18 = easiest (gets stroke last)
      -- Extra stroke on hole where stroke_index <= (handicap % 18), with 0 meaning no extras
      (pi.course_handicap / 18)
      + CASE WHEN cd.stroke_index <= (pi.course_handicap % 18) THEN 1 ELSE 0 END
        AS strokes_on_hole
    FROM public.tournament_scores ts
    JOIN player_info pi ON pi.player_id = ts.player_id
    JOIN public.course_data cd
      ON  cd.course_id   = v_course_id
      AND cd.tee_id      = COALESCE(pi.tee_id, (
            SELECT id FROM public.tees
            WHERE course_id = v_course_id ORDER BY slope ASC LIMIT 1
          ))
      AND cd.hole_number = ts.hole_number
    WHERE ts.round_id = v_round_id
  ),
  hole_net AS (
    SELECT player_id, team_id, hole_number, par, gross_score,
           gross_score - strokes_on_hole AS net_score
    FROM hole_scores
  ),
  team_best_per_hole AS (
    SELECT team_id, hole_number, par,
           MIN(net_score)   AS best_net,
           MIN(gross_score) AS best_gross
    FROM hole_net
    GROUP BY team_id, hole_number, par
  ),
  team_totals AS (
    SELECT team_id,
           SUM(best_net)    AS team_net_total,
           SUM(best_gross)  AS team_gross_total,
           SUM(par)         AS total_par,
           COUNT(*)         AS holes_completed,
           MAX(hole_number) AS thru
    FROM team_best_per_hole
    GROUP BY team_id
  ),
  team_players AS (
    SELECT pi.team_id,
           jsonb_agg(
             jsonb_build_object(
               'player_id',          pi.player_id,
               'player_name',        pn.player_name,
               'index',              pi.index_override,
               'full_course_handicap', pi.full_course_handicap,
               'course_handicap',    pi.course_handicap
             ) ORDER BY pi.index_override ASC NULLS LAST
           ) AS players
    FROM player_info pi
    JOIN player_names pn ON pn.player_id = pi.player_id
    GROUP BY pi.team_id
  )
  SELECT jsonb_build_object(
    'success', true,
    'round_id', v_round_id,
    'teams', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'team_id',         tt_info.id,
          'team_name',       tt_info.name,
          'players',         COALESCE(tp.players, '[]'::jsonb),
          'holes_completed', COALESCE(ttot.holes_completed, 0),
          'thru',            ttot.thru,
          'team_gross',      ttot.team_gross_total,
          'team_net',        ttot.team_net_total,
          'total_par',       ttot.total_par,
          'score_to_par',    ttot.team_net_total - ttot.total_par
        )
        ORDER BY
          COALESCE(ttot.holes_completed, 0) DESC,
          ttot.team_net_total ASC NULLS LAST,
          ttot.team_gross_total ASC NULLS LAST
      )
      FROM public.tournament_teams tt_info
      LEFT JOIN team_totals ttot ON ttot.team_id = tt_info.id
      LEFT JOIN team_players tp  ON tp.team_id   = tt_info.id
      WHERE tt_info.tournament_id = p_tournament_id
    ), '[]'::jsonb),
    'individuals', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'player_id',             pi.player_id,
          'player_name',           pn.player_name,
          'team_name',             pi.team_name,
          'index',                 pi.index_override,
          'full_course_handicap',  pi.full_course_handicap,
          'course_handicap',       pi.course_handicap,
          'holes_completed', COALESCE(ind.holes_completed, 0),
          'gross_total',     COALESCE(ind.gross_total, 0),
          'net_total',       COALESCE(ind.net_total, 0),
          'total_par',       COALESCE(ind.total_par, 0),
          'gross_to_par',    COALESCE(ind.gross_total, 0) - COALESCE(ind.total_par, 0),
          'net_to_par',      COALESCE(ind.net_total, 0) - COALESCE(ind.total_par, 0)
        )
        ORDER BY
          COALESCE(ind.holes_completed, 0) DESC,
          COALESCE(ind.net_total, 0) - COALESCE(ind.total_par, 0) ASC,
          COALESCE(ind.gross_total, 0) ASC
      )
      FROM player_info pi
      JOIN player_names pn ON pn.player_id = pi.player_id
      LEFT JOIN (
        SELECT hn.player_id,
               COUNT(*)            AS holes_completed,
               SUM(hn.gross_score) AS gross_total,
               SUM(hn.net_score)   AS net_total,
               SUM(hn.par)         AS total_par
        FROM hole_net hn
        GROUP BY hn.player_id
      ) ind ON ind.player_id = pi.player_id
    ), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_best_ball_leaderboard(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_best_ball_leaderboard(uuid, uuid) TO anon;
GRANT EXECUTE ON FUNCTION public.get_best_ball_leaderboard(uuid, uuid) TO service_role;
