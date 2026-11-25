-- One source for every round that feeds the tournament index: live tournament
-- results and pre-2026 historical scores. The index pools rounds by date across
-- seasons; the season argument only supplies settings (last M, best N).

CREATE OR REPLACE VIEW public.tournament_index_rounds
WITH (security_invoker = true) AS
SELECT
  rr.id                                   AS id,
  'real'::text                            AS source,
  rr.player_id                            AS player_id,
  CASE
    WHEN rr.nine = 'front' THEN t.name || ' (Front 9)'
    WHEN rr.nine = 'back'  THEN t.name || ' (Back 9)'
    ELSE t.name
  END                                     AS tournament_name,
  tr.date                                 AS round_date,
  t.end_date                              AS counts_after,
  ''::text                                AS course_nickname,
  rr.gross_total                          AS gross_score,
  rr.tee_rating                           AS rating,
  rr.tee_slope                            AS slope,
  GREATEST(1, COALESCE(tr.score_multiplier, 1)) AS score_multiplier,
  CASE WHEN rr.holes_completed = 18
       THEN rr.differential
       ELSE ROUND(rr.differential * 2.0, 2)
  END                                     AS differential_18h,
  CASE WHEN rr.holes_completed = 18
       THEN ROUND(rr.differential / 2.0, 2)
       ELSE rr.differential
  END                                     AS differential_9h
FROM public.tournament_round_results rr
JOIN public.tournaments t        ON t.id  = rr.tournament_id
JOIN public.tournament_rounds tr ON tr.id = rr.round_id
WHERE rr.holes_completed IN (9, 18)
  AND rr.differential IS NOT NULL
  AND NOT COALESCE(t.exclude_from_index, false)
  AND NOT COALESCE(tr.exclude_from_index, false)
  AND NOT COALESCE(t.is_test, false)

UNION ALL

SELECT
  hs.id,
  'historical'::text,
  hs.player_id,
  'Historical: ' || hs.course_nickname,
  -- Historical rows have no date; keep the existing convention that orders
  -- them before 2025 by round number.
  '2025-01-01'::date - hs.round_number,
  NULL::date,
  hs.course_nickname,
  hs.gross_score,
  hs.rating,
  hs.slope,
  1,
  ROUND(hs.differential * 2.0, 2),
  hs.differential
FROM public.historical_tournament_scores hs
WHERE hs.differential IS NOT NULL;

REVOKE ALL ON public.tournament_index_rounds FROM anon, authenticated;


CREATE OR REPLACE FUNCTION "public"."get_player_tournament_differentials_as_of"("p_player_id" "uuid", "p_season_id" "uuid", "p_as_of_date" "date") RETURNS TABLE("tournament_score_id" "uuid", "tournament_name" "text", "round_date" "date", "gross_total" integer, "rating" numeric, "slope" integer, "differential_18h" numeric, "differential_9h_eq" numeric, "score_multiplier" integer)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
#variable_conflict use_column
DECLARE
  v_last_m  integer;
  v_best_n  integer;
BEGIN
  SELECT s.handicap_tournament_last_m,
         COALESCE(s.handicap_tournament_best_n, 8)
    INTO v_last_m, v_best_n
    FROM public.seasons s
   WHERE s.id = p_season_id;

  IF v_best_n IS NULL THEN v_best_n := 8; END IF;

  RETURN QUERY
  WITH expanded AS (
    SELECT r.id, r.tournament_name, r.round_date, r.gross_score, r.rating, r.slope,
           r.differential_18h, r.differential_9h
      FROM public.tournament_index_rounds r
      CROSS JOIN generate_series(1, r.score_multiplier) g
     WHERE r.player_id = p_player_id
       AND r.round_date <= p_as_of_date
       -- A tournament only counts once it has ended (as of this date).
       AND (r.counts_after IS NULL OR r.counts_after < p_as_of_date)
  ),
  last_m_pool AS (
    SELECT *
      FROM expanded
     ORDER BY round_date DESC, id
     LIMIT CASE WHEN v_last_m IS NOT NULL THEN v_last_m ELSE 2147483647 END
  ),
  best_n_pool AS (
    SELECT *
      FROM last_m_pool
     ORDER BY differential_9h ASC
     LIMIT v_best_n
  )
  SELECT
    b.id,
    b.tournament_name,
    b.round_date,
    b.gross_score,
    b.rating,
    b.slope,
    b.differential_18h,
    b.differential_9h,
    1
  FROM best_n_pool b;
END;
$$;


CREATE OR REPLACE FUNCTION "public"."get_player_tournament_differentials"("p_player_id" "uuid", "p_season_id" "uuid") RETURNS TABLE("tournament_score_id" "uuid", "tournament_name" "text", "round_date" "date", "gross_total" integer, "rating" numeric, "slope" integer, "differential_18h" numeric, "differential_9h_eq" numeric, "score_multiplier" integer)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  RETURN QUERY
  SELECT *
    FROM public.get_player_tournament_differentials_as_of(
      p_player_id,
      p_season_id,
      (now() AT TIME ZONE public.league_setting_text(ARRAY['timezone'], 'America/New_York'))::date
    );
END;
$$;


CREATE OR REPLACE FUNCTION "public"."get_player_tournament_handicap_card"("p_player_id" "uuid", "p_season_id" "uuid" DEFAULT NULL::"uuid") RETURNS TABLE("row_id" "uuid", "source" "text", "tournament_name" "text", "round_date" "date", "course_nickname" "text", "gross_score" integer, "rating" numeric, "slope" integer, "differential_9h" numeric, "is_used" boolean, "times_counted" integer, "total_copies" integer)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
#variable_conflict use_column
DECLARE
  v_season_id uuid;
  v_last_m    integer;
  v_today     date := (now() AT TIME ZONE public.league_setting_text(ARRAY['timezone'], 'America/New_York'))::date;
BEGIN
  IF p_season_id IS NOT NULL THEN
    v_season_id := p_season_id;
  ELSE
    SELECT s.id INTO v_season_id FROM public.seasons s WHERE s.is_active = TRUE LIMIT 1;
  END IF;

  IF v_season_id IS NULL THEN RETURN; END IF;

  SELECT s.handicap_tournament_last_m INTO v_last_m
    FROM public.seasons s WHERE s.id = v_season_id;

  RETURN QUERY
  WITH expanded AS (
    SELECT r.id, r.source, r.tournament_name, r.round_date, r.course_nickname,
           r.gross_score, r.rating, r.slope, r.differential_9h
      FROM public.tournament_index_rounds r
      CROSS JOIN generate_series(1, r.score_multiplier) g
     WHERE r.player_id = p_player_id
       AND r.round_date <= v_today
       AND (r.counts_after IS NULL OR r.counts_after < v_today)
  ),
  window_pool AS (
    SELECT *
      FROM expanded
     ORDER BY round_date DESC, id
     LIMIT CASE WHEN v_last_m IS NOT NULL THEN v_last_m ELSE 2147483647 END
  ),
  window_by_nine AS (
    SELECT id, source, tournament_name, round_date, course_nickname,
           gross_score, rating, slope, differential_9h,
           COUNT(*)::int AS total_copies
    FROM window_pool
    GROUP BY id, source, tournament_name, round_date, course_nickname,
             gross_score, rating, slope, differential_9h
  ),
  used_rows AS (
    SELECT d.tournament_score_id AS id, COUNT(*)::int AS used_count
      FROM public.get_player_tournament_differentials(p_player_id, v_season_id) d
     GROUP BY d.tournament_score_id
  )
  SELECT
    w.id                              AS row_id,
    w.source,
    w.tournament_name,
    w.round_date,
    w.course_nickname,
    w.gross_score,
    w.rating,
    w.slope,
    w.differential_9h,
    (COALESCE(u.used_count, 0) > 0)   AS is_used,
    COALESCE(u.used_count, 0)::int    AS times_counted,
    w.total_copies
  FROM window_by_nine w
  LEFT JOIN used_rows u ON u.id = w.id
  ORDER BY w.round_date DESC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_tournament_differentials_as_of(uuid, uuid, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_player_tournament_differentials(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_player_tournament_handicap_card(uuid, uuid) TO authenticated;
