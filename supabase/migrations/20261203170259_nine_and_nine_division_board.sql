-- 2027 "9 and 9": live division board for a week.
-- One row per player in the week's (non-playoff) matches: division (= the
-- locked match position), holes scored so far ("thru"), gross, and net so far
-- using the player's own handicap spread over the holes played. Ranking while
-- rounds are in progress is by net to par through the holes played; after 9
-- holes that equals net score minus par, the Game 2 ranking. Once the week is
-- finalized, finalize's place and points are included.
--
-- Stroke order matches the app (calcStrokeCounts with the player's own
-- handicap): front nine gets strokes on odd SIs first (ascending) then even;
-- back nine even first then odd. Above 9 strokes every hole gets one and the
-- rest go to the lowest SIs.
--
-- SECURITY DEFINER because hole scores sit behind RLS; returns leaderboard
-- data only, so any signed-in player may call it.

CREATE OR REPLACE FUNCTION public.get_nine_and_nine_division_board(
  p_season_id uuid,
  p_week_number integer
)
RETURNS TABLE (
  division        integer,
  player_id       uuid,
  player_name     text,
  team_name       text,
  status          text,
  thru            integer,
  gross           integer,
  handicap        integer,
  net             numeric,
  par_thru        integer,
  net_to_par      numeric,
  division_place  integer,
  division_points numeric,
  weekly_score    numeric,
  finalized       boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
WITH rows AS (
  SELECT pm.id AS pm_id, m.course_id, pm.position, pm.nine_played,
         COALESCE(pm.player_tee_id, pm.opponent_tee_id) AS tee_id,
         pm.player_id, pm.player_absent AS absent, pm.opponent_absent AS other_absent,
         COALESCE(pm.player_handicap, 0) AS hcp, true AS is_player
    FROM public.player_matches pm
    JOIN public.matches m ON m.id = pm.match_id
   WHERE m.season_id = p_season_id AND m.week_number = p_week_number AND NOT m.is_playoff
     AND pm.player_id IS NOT NULL
  UNION ALL
  SELECT pm.id, m.course_id, pm.position, pm.nine_played,
         COALESCE(pm.opponent_tee_id, pm.player_tee_id),
         pm.opponent_id, pm.opponent_absent, pm.player_absent,
         COALESCE(pm.opponent_handicap, 0), false
    FROM public.player_matches pm
    JOIN public.matches m ON m.id = pm.match_id
   WHERE m.season_id = p_season_id AND m.week_number = p_week_number AND NOT m.is_playoff
     AND pm.opponent_id IS NOT NULL
),
-- Par and SI for the 9 positional holes of each row (identical across tees;
-- fall back to any tee on the course).
holes AS (
  SELECT r.pm_id, r.player_id, pos AS hole_pos, cd.par, cd.stroke_index AS si
    FROM rows r
    CROSS JOIN generate_series(1, 9) pos
    JOIN LATERAL (
      SELECT cd.par, cd.stroke_index
        FROM public.course_data cd
       WHERE cd.course_id = r.course_id
         AND cd.hole_number = CASE WHEN r.nine_played = 'back' THEN pos + 9 ELSE pos END
       ORDER BY (cd.tee_id = r.tee_id) DESC
       LIMIT 1
    ) cd ON true
),
ordered AS (
  SELECT h.*, r.hcp, r.nine_played,
         row_number() OVER (
           PARTITION BY h.pm_id, h.player_id
           ORDER BY CASE WHEN (h.si % 2 = 1) = (COALESCE(r.nine_played, 'front') <> 'back') THEN 0 ELSE 1 END, h.si
         ) AS alloc_rank,
         row_number() OVER (PARTITION BY h.pm_id, h.player_id ORDER BY h.si) AS si_rank
    FROM holes h
    JOIN rows r ON r.pm_id = h.pm_id AND r.player_id = h.player_id
),
scored AS (
  SELECT o.pm_id, o.player_id,
         CASE WHEN r.is_player
              THEN (ARRAY[s.p_hole1, s.p_hole2, s.p_hole3, s.p_hole4, s.p_hole5, s.p_hole6, s.p_hole7, s.p_hole8, s.p_hole9])[o.hole_pos]
              ELSE (ARRAY[s.o_hole1, s.o_hole2, s.o_hole3, s.o_hole4, s.o_hole5, s.o_hole6, s.o_hole7, s.o_hole8, s.o_hole9])[o.hole_pos]
         END AS strokes,
         o.par,
         CASE WHEN o.hcp <= 0 THEN 0
              WHEN o.hcp <= 9 THEN (o.alloc_rank <= o.hcp)::int
              ELSE 1 + (o.si_rank <= o.hcp - 9)::int
         END AS hcp_strokes
    FROM ordered o
    JOIN rows r ON r.pm_id = o.pm_id AND r.player_id = o.player_id
    LEFT JOIN public.scores s ON s.id = o.pm_id
),
totals AS (
  SELECT pm_id, player_id,
         count(*) FILTER (WHERE strokes > 0)::int                        AS thru,
         COALESCE(sum(strokes) FILTER (WHERE strokes > 0), 0)::int       AS gross,
         COALESCE(sum(hcp_strokes) FILTER (WHERE strokes > 0), 0)::int   AS strokes_used,
         COALESCE(sum(par) FILTER (WHERE strokes > 0), 0)::int           AS par_thru
    FROM scored
   GROUP BY pm_id, player_id
)
SELECT DISTINCT ON (r.player_id)
       r.position AS division,
       r.player_id,
       p.name AS player_name,
       tm.team_name,
       CASE WHEN r.absent THEN 'forfeit'
            WHEN r.other_absent THEN 'solo'
            WHEN COALESCE(t.thru, 0) = 0 THEN 'not_started'
            WHEN t.thru < 9 THEN 'playing'
            ELSE 'finished' END AS status,
       COALESCE(t.thru, 0) AS thru,
       CASE WHEN COALESCE(t.thru, 0) > 0 AND NOT r.absent THEN t.gross END AS gross,
       r.hcp AS handicap,
       CASE WHEN COALESCE(t.thru, 0) > 0 AND NOT r.absent THEN (t.gross - t.strokes_used)::numeric END AS net,
       CASE WHEN COALESCE(t.thru, 0) > 0 AND NOT r.absent THEN t.par_thru END AS par_thru,
       CASE WHEN COALESCE(t.thru, 0) > 0 AND NOT r.absent THEN (t.gross - t.strokes_used - t.par_thru)::numeric END AS net_to_par,
       e.division_place,
       e.division_points,
       e.weekly_score,
       (e.finalized_at IS NOT NULL) AS finalized
  FROM rows r
  JOIN public.players p ON p.id = r.player_id
  LEFT JOIN totals t ON t.pm_id = r.pm_id AND t.player_id = r.player_id
  LEFT JOIN LATERAL (
    SELECT tt.name AS team_name
      FROM public.team_players tp
      JOIN public.teams tt ON tt.id = tp.team_id AND tt.season_id = p_season_id
     WHERE tp.player_id = r.player_id
     LIMIT 1
  ) tm ON true
  LEFT JOIN public.player_round_entries e
    ON e.season_id = p_season_id AND e.week_number = p_week_number AND e.player_id = r.player_id
 ORDER BY r.player_id, r.absent;
$$;

GRANT EXECUTE ON FUNCTION public.get_nine_and_nine_division_board(uuid, integer) TO authenticated;
