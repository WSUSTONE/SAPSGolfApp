-- =============================================================================
-- Fix get_best_ball_leaderboard
--
-- Two fixes:
--   1. Handicap index fallback: use COALESCE(index_override, players.handicap_index, 0)
--      instead of COALESCE(index_override, 0). A player with no tournament override
--      should fall back to their loaded handicap index, NOT scratch (0).
--   2. Score source: read per-hole gross from tournament_scores.hole_scores (JSONB),
--      which is what the best_ball_2 entry path (upsert_b3o4_hole_score) actually
--      writes. The previous version read ts.score / ts.hole_number (the legacy
--      per-hole row model), which is never populated for best_ball_2 — so the
--      leaderboard always showed teams with no scores.
--
-- Everything else (team grouping by tournament_teams.team_id, 85% best-ball
-- allowance, MIN-net / MIN-gross per hole, sort order) is preserved.
-- =============================================================================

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
      -- Effective index actually used: tournament override, else loaded index
      COALESCE(tp.index_override, p.handicap_index) AS index_used,
      tp.tee_id,
      t.slope,
      t.rating,
      t.par_total,
      -- Step 1: full course handicap from effective index
      -- SAPS indexes are 9-hole; double to 18-hole for best ball calculation.
      ROUND(
        (COALESCE(tp.index_override, p.handicap_index, 0) * 2 * COALESCE(t.slope, 113)) / 113.0
        + (COALESCE(t.rating, 72) - COALESCE(t.par_total, 72))
      )::integer AS full_course_handicap,
      -- Step 2: 85% allowance applied to course handicap (USGA 2-person best ball)
      ROUND(
        ROUND(
          (COALESCE(tp.index_override, p.handicap_index, 0) * 2 * COALESCE(t.slope, 113)) / 113.0
          + (COALESCE(t.rating, 72) - COALESCE(t.par_total, 72))
        ) * 0.85
      )::integer AS course_handicap
    FROM public.tournament_players tp
    JOIN public.tournament_teams tt ON tt.id = tp.team_id
    JOIN public.players p ON p.id = tp.player_id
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
  -- Expand each player's hole_scores JSONB ({"1": 5, "2": 4, ...}) into one row
  -- per scored hole. This is the storage model written by upsert_b3o4_hole_score.
  hole_scores AS (
    SELECT
      ts.player_id,
      (kv.key)::integer        AS hole_number,
      (kv.value)::integer      AS gross_score,
      cd.par,
      cd.stroke_index,
      pi.course_handicap,
      pi.team_id,
      -- USGA stroke allocation: base strokes every hole, extra on lowest-SI holes
      (pi.course_handicap / 18)
      + CASE WHEN cd.stroke_index <= (pi.course_handicap % 18) THEN 1 ELSE 0 END
        AS strokes_on_hole
    FROM public.tournament_scores ts
    JOIN player_info pi ON pi.player_id = ts.player_id
    CROSS JOIN LATERAL jsonb_each_text(ts.hole_scores) AS kv(key, value)
    JOIN public.course_data cd
      ON  cd.course_id   = v_course_id
      AND cd.tee_id      = COALESCE(pi.tee_id, (
            SELECT id FROM public.tees
            WHERE course_id = v_course_id ORDER BY slope ASC LIMIT 1
          ))
      AND cd.hole_number = (kv.key)::integer
    WHERE ts.round_id = v_round_id
      AND ts.hole_scores IS NOT NULL
      AND kv.value IS NOT NULL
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
               'player_id',            pi.player_id,
               'player_name',          pn.player_name,
               'index',                pi.index_used,
               'full_course_handicap', pi.full_course_handicap,
               'course_handicap',      pi.course_handicap
             ) ORDER BY pi.index_used ASC NULLS LAST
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
          'index',                 pi.index_used,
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
