-- 2027 "9 and 9" season standings, from finalized weeks only.
-- Players: season totals of weekly score (Game 1 + Game 2) and its parts.
-- Teams: season total of the weekly best-4 team totals (spec §7).
-- Ranking (ties share a place) is done by the clients.

CREATE OR REPLACE VIEW public.nine_and_nine_player_season_standings
WITH (security_invoker = true) AS
SELECT e.season_id,
       e.player_id,
       p.name AS player_name,
       tm.team_id,
       tm.team_name,
       tm.position,
       count(*)                                              AS weeks,
       count(*) FILTER (WHERE e.status <> 'forfeit')         AS rounds_played,
       count(*) FILTER (WHERE e.status = 'forfeit')          AS forfeits,
       COALESCE(sum(e.match_points), 0)                      AS match_points,
       COALESCE(sum(e.division_points), 0)                   AS division_points,
       COALESCE(sum(e.weekly_score), 0)                      AS total_score,
       round(avg(e.weekly_score) FILTER (WHERE e.status <> 'forfeit'), 2) AS avg_weekly_score,
       max(e.weekly_score)                                   AS best_weekly_score,
       count(*) FILTER (WHERE e.division_place = 1)          AS division_wins
  FROM public.player_round_entries e
  JOIN public.players p ON p.id = e.player_id
  LEFT JOIN LATERAL (
    SELECT t.id AS team_id, t.name AS team_name, tp.position
      FROM public.team_players tp
      JOIN public.teams t ON t.id = tp.team_id
     WHERE tp.player_id = e.player_id AND t.season_id = e.season_id
     LIMIT 1
  ) tm ON true
 WHERE e.finalized_at IS NOT NULL
 GROUP BY e.season_id, e.player_id, p.name, tm.team_id, tm.team_name, tm.position;

CREATE OR REPLACE VIEW public.nine_and_nine_team_season_standings
WITH (security_invoker = true) AS
WITH weekly AS (
  SELECT w.season_id, w.week_number, w.team_id, w.team_total,
         rank() OVER (PARTITION BY w.season_id, w.week_number ORDER BY w.team_total DESC NULLS LAST) AS week_rank
    FROM public.nine_and_nine_team_week_totals w
)
SELECT w.season_id,
       w.team_id,
       t.name AS team_name,
       count(*)                                 AS weeks,
       COALESCE(sum(w.team_total), 0)           AS total_score,
       round(avg(w.team_total), 2)              AS avg_weekly_total,
       max(w.team_total)                        AS best_weekly_total,
       count(*) FILTER (WHERE w.week_rank = 1)  AS week_wins
  FROM weekly w
  JOIN public.teams t ON t.id = w.team_id
 GROUP BY w.season_id, w.team_id, t.name;

GRANT SELECT ON public.nine_and_nine_player_season_standings TO authenticated;
GRANT SELECT ON public.nine_and_nine_team_season_standings TO authenticated;
