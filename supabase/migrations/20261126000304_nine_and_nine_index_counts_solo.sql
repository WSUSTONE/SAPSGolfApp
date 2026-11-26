-- Solo rounds and the match index. A per-season handicap setting decides
-- whether a player's round counts when the other player was absent (2027
-- "9 and 9" spec §6). It defaults to false, so existing seasons keep the rule
-- that both players must have played. Admins set it in Handicap Management.
-- Starts from the definitions in 20261110211245_league_settings.sql.

ALTER TABLE public.seasons
  ADD COLUMN IF NOT EXISTS handicap_count_solo_rounds boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION "public"."get_player_last_20_gross"("p_player_id" "uuid") RETURNS TABLE("match_id" "uuid", "round_date" "date", "course_id" "uuid", "course_name" "text", "tee_id" "uuid", "tee_name" "text", "nine_played" "text", "gross_total" integer, "adjusted_gross_total" integer, "is_historical" boolean)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  -- Player-side: this player is listed as player_id
  SELECT
    pm.id                                                      AS match_id,
    m.date                                                     AS round_date,
    m.course_id                                                AS course_id,
    c.name                                                     AS course_name,
    pm.player_tee_id                                           AS tee_id,
    t.name                                                     AS tee_name,
    pm.nine_played                                             AS nine_played,
    pm.gross_score                                             AS gross_total,
    pm.adjusted_gross_score                                    AS adjusted_gross_total,
    FALSE                                                      AS is_historical
  FROM public.player_matches pm
  JOIN public.matches m   ON m.id = pm.match_id
  JOIN public.seasons s   ON s.id = m.season_id
  JOIN public.courses c   ON c.id = m.course_id
  LEFT JOIN public.tees t ON t.id = pm.player_tee_id
  WHERE pm.player_id       = p_player_id
    AND pm.gross_score     IS NOT NULL
    AND pm.player_absent   = FALSE
    -- Season setting: a round counts even when the opponent didn't show.
    AND (pm.opponent_absent = FALSE OR s.handicap_count_solo_rounds)

  UNION ALL

  -- Opponent-side: single-row-per-pair model stores opponent score here
  SELECT
    pm.id                                                      AS match_id,
    m.date                                                     AS round_date,
    m.course_id                                                AS course_id,
    c.name                                                     AS course_name,
    COALESCE(pm.opponent_tee_id, pm.player_tee_id)             AS tee_id,
    t.name                                                     AS tee_name,
    pm.nine_played                                             AS nine_played,
    pm.opponent_gross_score                                    AS gross_total,
    pm.opponent_adjusted_gross_score                           AS adjusted_gross_total,
    FALSE                                                      AS is_historical
  FROM public.player_matches pm
  JOIN public.matches m   ON m.id = pm.match_id
  JOIN public.seasons s   ON s.id = m.season_id
  JOIN public.courses c   ON c.id = m.course_id
  LEFT JOIN public.tees t ON t.id = COALESCE(pm.opponent_tee_id, pm.player_tee_id)
  WHERE pm.opponent_id         = p_player_id
    AND pm.opponent_gross_score IS NOT NULL
    AND pm.opponent_absent     = FALSE
    AND (pm.player_absent      = FALSE OR s.handicap_count_solo_rounds)

  UNION ALL

  -- Historical scorecard records (imported past-season data)
  SELECT
    hs.id                                                      AS match_id,
    hs.round_date                                              AS round_date,
    hs.course_id                                               AS course_id,
    c.name                                                     AS course_name,
    hs.tee_id                                                  AS tee_id,
    t.name                                                     AS tee_name,
    hs.nine_played                                             AS nine_played,
    hs.gross_score                                             AS gross_total,
    hs.adjusted_gross_score                                    AS adjusted_gross_total,
    TRUE                                                       AS is_historical
  FROM public.historical_scorecards hs
  JOIN public.courses c   ON c.id = hs.course_id
  LEFT JOIN public.tees t ON t.id = hs.tee_id
  WHERE hs.player_id = p_player_id

  ORDER BY 2 DESC
  LIMIT public.league_setting_int(ARRAY['handicap', 'matchIndex', 'poolSize'], 20);
$$;

CREATE OR REPLACE FUNCTION "public"."get_player_last_20_gross_as_of"("p_player_id" "uuid", "p_as_of_date" "date") RETURNS TABLE("match_id" "uuid", "round_date" "date", "course_id" "uuid", "course_name" "text", "tee_id" "uuid", "tee_name" "text", "nine_played" "text", "gross_total" integer, "adjusted_gross_total" integer, "is_historical" boolean)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT
    pm.id                                                      AS match_id,
    m.date                                                     AS round_date,
    m.course_id                                                AS course_id,
    c.name                                                     AS course_name,
    pm.player_tee_id                                           AS tee_id,
    t.name                                                     AS tee_name,
    pm.nine_played                                             AS nine_played,
    pm.gross_score                                             AS gross_total,
    pm.adjusted_gross_score                                    AS adjusted_gross_total,
    FALSE                                                      AS is_historical
  FROM public.player_matches pm
  JOIN public.matches m   ON m.id = pm.match_id
  JOIN public.seasons s   ON s.id = m.season_id
  JOIN public.courses c   ON c.id = m.course_id
  LEFT JOIN public.tees t ON t.id = pm.player_tee_id
  WHERE pm.player_id       = p_player_id
    AND pm.gross_score     IS NOT NULL
    AND pm.player_absent   = FALSE
    -- Season setting: a round counts even when the opponent didn't show.
    AND (pm.opponent_absent = FALSE OR s.handicap_count_solo_rounds)
    AND m.date            <= p_as_of_date

  UNION ALL

  SELECT
    pm.id                                                      AS match_id,
    m.date                                                     AS round_date,
    m.course_id                                                AS course_id,
    c.name                                                     AS course_name,
    COALESCE(pm.opponent_tee_id, pm.player_tee_id)             AS tee_id,
    t.name                                                     AS tee_name,
    pm.nine_played                                             AS nine_played,
    pm.opponent_gross_score                                    AS gross_total,
    pm.opponent_adjusted_gross_score                           AS adjusted_gross_total,
    FALSE                                                      AS is_historical
  FROM public.player_matches pm
  JOIN public.matches m   ON m.id = pm.match_id
  JOIN public.seasons s   ON s.id = m.season_id
  JOIN public.courses c   ON c.id = m.course_id
  LEFT JOIN public.tees t ON t.id = COALESCE(pm.opponent_tee_id, pm.player_tee_id)
  WHERE pm.opponent_id         = p_player_id
    AND pm.opponent_gross_score IS NOT NULL
    AND pm.opponent_absent     = FALSE
    AND (pm.player_absent      = FALSE OR s.handicap_count_solo_rounds)
    AND m.date                <= p_as_of_date

  UNION ALL

  SELECT
    hs.id                                                      AS match_id,
    hs.round_date                                              AS round_date,
    hs.course_id                                               AS course_id,
    c.name                                                     AS course_name,
    hs.tee_id                                                  AS tee_id,
    t.name                                                     AS tee_name,
    hs.nine_played                                             AS nine_played,
    hs.gross_score                                             AS gross_total,
    hs.adjusted_gross_score                                    AS adjusted_gross_total,
    TRUE                                                       AS is_historical
  FROM public.historical_scorecards hs
  JOIN public.courses c   ON c.id = hs.course_id
  LEFT JOIN public.tees t ON t.id = hs.tee_id
  WHERE hs.player_id  = p_player_id
    AND hs.round_date <= p_as_of_date

  ORDER BY 2 DESC
  LIMIT public.league_setting_int(ARRAY['handicap', 'matchIndex', 'poolSize'], 20);
$$;

