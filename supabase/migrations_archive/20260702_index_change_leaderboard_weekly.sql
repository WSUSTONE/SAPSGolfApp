-- =============================================================================
-- Redefine index_change_leaderboard for the weekly player_index_history shape.
--
-- Old version assumed one row per (player, season) and joined players.index
-- for "current" -- now that the table holds one row per (player, season, week)
-- it would emit a leaderboard row per week. Rewritten to aggregate per
-- (player, season): starting_index = earliest recorded week's value,
-- current_index = latest recorded week's value. Both come from the weekly
-- table so the comparison is fully season-scoped (works for past seasons too,
-- unlike joining the cross-season players.index).
--
-- Handicap index: lower is better, so a decrease is an improvement.
-- =============================================================================

-- DROP first: CREATE OR REPLACE VIEW cannot insert/reorder columns, and this
-- redefinition adds starting_week/current_week mid-list. Nothing has a hard DB
-- dependency on this view (the leaderboard page queries it at runtime).
DROP VIEW IF EXISTS public.index_change_leaderboard;

CREATE VIEW public.index_change_leaderboard AS
WITH bounds AS (
  SELECT
    pih.player_id,
    pih.season_id,
    MIN(pih.week_number) AS first_week,
    MAX(pih.week_number) AS last_week
  FROM public.player_index_history pih
  GROUP BY pih.player_id, pih.season_id
)
SELECT
  b.player_id,
  b.season_id,
  b.first_week                                  AS starting_week,
  b.last_week                                   AS current_week,
  first_pih.index_value                         AS starting_index,
  last_pih.index_value                          AS current_index,
  CASE
    WHEN first_pih.index_value = 0 THEN NULL
    ELSE ROUND(((last_pih.index_value - first_pih.index_value) / first_pih.index_value * 100), 2)
  END                                           AS percent_change,
  CASE
    WHEN last_pih.index_value < first_pih.index_value THEN 'improved'
    WHEN last_pih.index_value > first_pih.index_value THEN 'increased'
    ELSE 'unchanged'
  END                                           AS trend,
  p.name                                        AS player_name,
  s.name                                        AS season_name
FROM bounds b
JOIN public.player_index_history first_pih
  ON first_pih.player_id = b.player_id
 AND first_pih.season_id = b.season_id
 AND first_pih.week_number = b.first_week
JOIN public.player_index_history last_pih
  ON last_pih.player_id = b.player_id
 AND last_pih.season_id = b.season_id
 AND last_pih.week_number = b.last_week
JOIN public.players p ON p.id = b.player_id
JOIN public.seasons s ON s.id = b.season_id;

COMMENT ON VIEW public.index_change_leaderboard IS
  'Per (player, season): index change from the earliest recorded week to the '
  'latest recorded week in player_index_history. Lower index is better, so '
  'trend=improved means the index dropped.';
