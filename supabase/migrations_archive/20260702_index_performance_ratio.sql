-- =============================================================================
-- Index performance ratio.
--
-- League metric (previously maintained in an admin Excel sheet):
--   ratio = (starting_index + C) / (current_index + C)
-- where C is a per-season constant (historically ~11.228571, believed to be a
-- league-average index). ratio = 1.000 means no change, > 1 means the index
-- dropped (improvement), < 1 means it grew. The additive C keeps the
-- denominator positive for plus/near-scratch golfers and dampens the swing.
--
-- C now lives on seasons.index_performance_constant so it's adjustable per
-- season instead of a magic literal. Default matches the historical Excel
-- value exactly so nothing changes for existing data.
--
-- Exposed in two places:
--   * index_change_leaderboard (live, in-season: earliest vs latest week)
--   * player_season_recap.index_performance_ratio (finalized: starting vs
--     ending index), computed by finalize_season_recap.
-- =============================================================================


-- ── 1. Season constant ───────────────────────────────────────────────────────

ALTER TABLE public.seasons
  ADD COLUMN IF NOT EXISTS index_performance_constant numeric NOT NULL DEFAULT 11.228571;

COMMENT ON COLUMN public.seasons.index_performance_constant IS
  'Additive constant C in the index performance ratio (start+C)/(current+C). '
  'Historically a league-average index (~11.228571). Keeps the denominator '
  'positive for plus golfers and dampens the ratio swing.';


-- ── 2. index_change_leaderboard: add index_performance_ratio ─────────────────
-- DROP+CREATE (superseding 20260702_index_change_leaderboard_weekly.sql):
-- CREATE OR REPLACE VIEW can't add a column mid-list, and this adds the ratio.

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
  -- (start + C) / (current + C); NULL-guarded if denominator <= 0 (only at
  -- roughly a +11 handicap, effectively impossible, but avoids a div-by-zero).
  CASE
    WHEN (last_pih.index_value + s.index_performance_constant) <= 0 THEN NULL
    ELSE ROUND(
      (first_pih.index_value + s.index_performance_constant)
      / (last_pih.index_value + s.index_performance_constant),
      4
    )
  END                                           AS index_performance_ratio,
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
JOIN public.players p  ON p.id = b.player_id
JOIN public.seasons s  ON s.id = b.season_id;

COMMENT ON VIEW public.index_change_leaderboard IS
  'Per (player, season): index change from earliest to latest recorded week. '
  'index_performance_ratio = (start+C)/(current+C) using '
  'seasons.index_performance_constant. Lower index is better, so >1 / trend='
  'improved means the index dropped.';


-- ── 3. player_season_recap: performance ratio column ─────────────────────────

ALTER TABLE public.player_season_recap
  ADD COLUMN IF NOT EXISTS index_performance_ratio numeric(6,4);

COMMENT ON COLUMN public.player_season_recap.index_performance_ratio IS
  'Season index performance: (starting_index + C) / (ending_index + C) using '
  'the season''s index_performance_constant. >1 means the index dropped '
  '(improved) over the season. Used for draft input.';
