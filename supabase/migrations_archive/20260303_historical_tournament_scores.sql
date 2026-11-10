-- =============================================================================
-- historical_tournament_scores: Stores legacy 9-hole tournament scores
-- imported from the 2025 SAPS HCP Worksheet.
--
-- Date: 2026-03-03
--
-- Design:
--   - Self-contained rows with rating/slope/differential baked in (no FK to
--     courses or tees required — the data predates structured course records).
--   - Used as a FALLBACK by get_player_tournament_differentials when a player
--     has zero real tournament_round_results for a given season.
--   - Once real tournament data accumulates for a player the historical rows
--     are automatically ignored by the pipeline.
--   - Scores are 9-hole values. The differential stored is the 9-hole
--     differential: (gross - rating) * 113 / slope.
--   - The 3× new-member multiplier is preserved by storing each score the
--     appropriate number of times (the spreadsheet already expanded them).
-- =============================================================================

-- 1. Create the table
CREATE TABLE IF NOT EXISTS public.historical_tournament_scores (
  id               uuid          NOT NULL DEFAULT gen_random_uuid(),
  player_id        uuid          NOT NULL,
  season_id        uuid          NULL,
  round_number     integer       NOT NULL,      -- 1 = newest, 20 = oldest
  course_nickname  text          NOT NULL,       -- "sat", "Friday", "widgi", etc.
  gross_score      integer       NOT NULL,       -- 9-hole gross
  rating           numeric(5,2)  NOT NULL,       -- 9-hole course rating
  slope            integer       NOT NULL,       -- slope rating
  differential     numeric(6,2)  NOT NULL,       -- 9-hole differential
  source           text          NOT NULL DEFAULT '2025 SAPS HCP Worksheet',
  created_at       timestamptz   NOT NULL DEFAULT now(),
  updated_at       timestamptz   NOT NULL DEFAULT now(),

  CONSTRAINT historical_tournament_scores_pkey PRIMARY KEY (id),
  CONSTRAINT historical_tournament_scores_player_id_fkey
    FOREIGN KEY (player_id) REFERENCES public.players(id) ON DELETE CASCADE,
  CONSTRAINT historical_tournament_scores_season_id_fkey
    FOREIGN KEY (season_id) REFERENCES public.seasons(id) ON DELETE SET NULL
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_hts_player_season
  ON public.historical_tournament_scores(player_id, season_id);
CREATE INDEX IF NOT EXISTS idx_hts_player_round
  ON public.historical_tournament_scores(player_id, round_number);

-- Auto-update updated_at
CREATE TRIGGER trg_historical_tournament_scores_updated_at
  BEFORE UPDATE ON public.historical_tournament_scores
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();


-- 2. RLS
ALTER TABLE public.historical_tournament_scores ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can read historical tournament scores"
  ON public.historical_tournament_scores FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Service role full access to historical tournament scores"
  ON public.historical_tournament_scores FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- Admins can insert/update/delete via RPC (SECURITY DEFINER), but also allow
-- direct writes for the admin RLS policy pattern used elsewhere:
CREATE POLICY "Admins can manage historical tournament scores"
  ON public.historical_tournament_scores FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
        FROM public.player_auth_mappings pam
        JOIN public.admins a ON a.player_id = pam.player_id
       WHERE pam.auth_user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
        FROM public.player_auth_mappings pam
        JOIN public.admins a ON a.player_id = pam.player_id
       WHERE pam.auth_user_id = auth.uid()
    )
  );


-- =============================================================================
-- 3. Update get_player_tournament_differentials to fall back to historical
--    scores when a player has no real tournament_round_results for the season.
--
--    The historical data is 9-hole, so we return it as:
--      differential_18h = differential * 2   (scale up to 18h equivalent)
--      differential_9h_eq = differential     (already 9h)
--    This keeps the downstream compute_player_tournament_index correct since
--    it averages differential_9h_eq values.
-- =============================================================================
CREATE OR REPLACE FUNCTION public.get_player_tournament_differentials(
  p_player_id uuid,
  p_season_id uuid
)
RETURNS TABLE(
  tournament_score_id  uuid,
  tournament_name      text,
  round_date           date,
  gross_total          integer,
  rating               numeric,
  slope                integer,
  differential_18h     numeric,
  differential_9h_eq   numeric
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_last_m       integer;
  v_best_n       integer;
  v_real_count   integer;
BEGIN
  -- Pull season config (default best_n to 8, matching match play best-8-of-20)
  SELECT s.handicap_tournament_last_m,
         COALESCE(s.handicap_tournament_best_n, 8)
    INTO v_last_m, v_best_n
    FROM public.seasons s
   WHERE s.id = p_season_id;

  -- Fallback if season not found
  IF v_best_n IS NULL THEN v_best_n := 8; END IF;

  -- Check if player has any real tournament round results for this season
  SELECT COUNT(*)
    INTO v_real_count
    FROM public.tournament_round_results rr
   WHERE rr.player_id       = p_player_id
     AND rr.season_id       = p_season_id
     AND rr.holes_completed = 18
     AND rr.differential    IS NOT NULL;

  IF v_real_count > 0 THEN
    -- ── Real tournament data path (unchanged logic) ──
    RETURN QUERY
    WITH raw AS (
      SELECT
        rr.id                    AS tournament_score_id,
        t.name                   AS tournament_name,
        tr.date                  AS round_date,
        rr.gross_total           AS gross_total,
        rr.tee_rating            AS rating,
        rr.tee_slope             AS slope,
        rr.differential          AS differential_18h
      FROM public.tournament_round_results rr
      JOIN public.tournaments t       ON t.id  = rr.tournament_id
      JOIN public.tournament_rounds tr ON tr.id = rr.round_id
      WHERE rr.player_id       = p_player_id
        AND rr.season_id       = p_season_id
        AND rr.holes_completed = 18
        AND rr.differential    IS NOT NULL
      ORDER BY tr.date DESC
    ),
    last_m_pool AS (
      SELECT *
        FROM raw
       LIMIT CASE WHEN v_last_m IS NOT NULL THEN v_last_m ELSE 2147483647 END
    ),
    best_n_pool AS (
      SELECT *
        FROM last_m_pool
       ORDER BY differential_18h ASC
       LIMIT CASE WHEN v_best_n IS NOT NULL THEN v_best_n ELSE 2147483647 END
    )
    SELECT
      b.tournament_score_id,
      b.tournament_name,
      b.round_date,
      b.gross_total,
      b.rating,
      b.slope,
      b.differential_18h,
      ROUND(b.differential_18h / 2.0, 2) AS differential_9h_eq
    FROM best_n_pool b;

  ELSE
    -- ── Historical fallback path ──
    -- Data is already 9-hole. Apply same last_m / best_n logic.
    RETURN QUERY
    WITH raw AS (
      SELECT
        hs.id                                  AS tournament_score_id,
        ('Historical: ' || hs.course_nickname) AS tournament_name,
        ('2025-01-01'::date - hs.round_number) AS round_date,
        hs.gross_score                         AS gross_total,
        hs.rating                              AS rating,
        hs.slope                               AS slope,
        hs.differential                        AS differential_9h
      FROM public.historical_tournament_scores hs
      WHERE hs.player_id = p_player_id
        AND (hs.season_id = p_season_id OR hs.season_id IS NULL)
        AND hs.differential IS NOT NULL
      ORDER BY hs.round_number ASC   -- round 1 = newest
    ),
    last_m_pool AS (
      SELECT *
        FROM raw
       LIMIT CASE WHEN v_last_m IS NOT NULL THEN v_last_m ELSE 2147483647 END
    ),
    best_n_pool AS (
      SELECT *
        FROM last_m_pool
       ORDER BY differential_9h ASC
       LIMIT CASE WHEN v_best_n IS NOT NULL THEN v_best_n ELSE 2147483647 END
    )
    SELECT
      b.tournament_score_id,
      b.tournament_name,
      b.round_date,
      b.gross_total,
      b.rating,
      b.slope,
      ROUND(b.differential_9h * 2.0, 2) AS differential_18h,   -- scale to 18h for display
      b.differential_9h                  AS differential_9h_eq  -- already 9h
    FROM best_n_pool b;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_tournament_differentials(uuid, uuid) TO authenticated;


-- =============================================================================
-- 4. Import RPC: single row
-- =============================================================================
CREATE OR REPLACE FUNCTION public.import_historical_tournament_9h_score(
  p_player_name      text,
  p_round_number     integer,
  p_course_nickname  text,
  p_gross_score      integer,
  p_rating           numeric,
  p_slope            integer,
  p_differential     numeric,
  p_season_name      text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_player_id  uuid;
  v_season_id  uuid;
  v_record_id  uuid;
BEGIN
  -- 1. Resolve player by name
  SELECT p.id INTO v_player_id
    FROM public.players p
   WHERE lower(trim(p.name)) = lower(trim(p_player_name))
   LIMIT 1;

  IF v_player_id IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', format('Player not found: %s', p_player_name)
    );
  END IF;

  -- 2. Optionally resolve season
  IF p_season_name IS NOT NULL THEN
    SELECT s.id INTO v_season_id
      FROM public.seasons s
     WHERE lower(trim(s.name)) = lower(trim(p_season_name))
     LIMIT 1;
  END IF;

  -- 3. Insert
  INSERT INTO public.historical_tournament_scores (
    player_id, season_id, round_number, course_nickname,
    gross_score, rating, slope, differential
  ) VALUES (
    v_player_id, v_season_id, p_round_number, p_course_nickname,
    p_gross_score, p_rating, p_slope, p_differential
  )
  RETURNING id INTO v_record_id;

  RETURN jsonb_build_object(
    'success', true,
    'id', v_record_id,
    'player_id', v_player_id
  );

EXCEPTION WHEN others THEN
  RETURN jsonb_build_object(
    'success', false,
    'error', SQLERRM
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.import_historical_tournament_9h_score(
  text, integer, text, integer, numeric, integer, numeric, text
) TO authenticated;


-- =============================================================================
-- 5. Batch import RPC
-- =============================================================================
CREATE OR REPLACE FUNCTION public.import_historical_tournament_9h_scores_batch(
  p_scores jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row       jsonb;
  v_result    jsonb;
  v_results   jsonb[] := '{}';
  v_success   integer := 0;
  v_failed    integer := 0;
  v_idx       integer := 0;
BEGIN
  FOR v_row IN SELECT * FROM jsonb_array_elements(p_scores)
  LOOP
    v_idx := v_idx + 1;

    BEGIN
      v_result := public.import_historical_tournament_9h_score(
        (v_row ->> 'player_name')::text,
        (v_row ->> 'round_number')::integer,
        (v_row ->> 'course_nickname')::text,
        (v_row ->> 'gross_score')::integer,
        (v_row ->> 'rating')::numeric,
        (v_row ->> 'slope')::integer,
        (v_row ->> 'differential')::numeric,
        (v_row ->> 'season_name')::text
      );

      IF (v_result ->> 'success')::boolean THEN
        v_success := v_success + 1;
      ELSE
        v_failed := v_failed + 1;
      END IF;

      v_results := v_results || jsonb_build_object(
        'row', v_idx,
        'result', v_result
      );
    EXCEPTION WHEN OTHERS THEN
      v_failed := v_failed + 1;
      v_results := v_results || jsonb_build_object(
        'row', v_idx,
        'result', jsonb_build_object(
          'success', false,
          'error', SQLERRM
        )
      );
    END;
  END LOOP;

  RETURN jsonb_build_object(
    'total', v_idx,
    'success', v_success,
    'failed', v_failed,
    'results', to_jsonb(v_results)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.import_historical_tournament_9h_scores_batch(jsonb) TO authenticated;


-- =============================================================================
-- 5b. Batch import by player_id (for retry after manual player linking)
--     Each row: { player_id, round_number, course_nickname, gross_score,
--                 rating, slope, differential }
-- =============================================================================
CREATE OR REPLACE FUNCTION public.import_historical_tournament_9h_scores_by_id_batch(
  p_scores jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row       jsonb;
  v_success   integer := 0;
  v_failed    integer := 0;
  v_idx       integer := 0;
BEGIN
  FOR v_row IN SELECT * FROM jsonb_array_elements(p_scores)
  LOOP
    v_idx := v_idx + 1;

    BEGIN
      INSERT INTO public.historical_tournament_scores (
        player_id, round_number, course_nickname,
        gross_score, rating, slope, differential
      ) VALUES (
        (v_row ->> 'player_id')::uuid,
        (v_row ->> 'round_number')::integer,
        (v_row ->> 'course_nickname')::text,
        (v_row ->> 'gross_score')::integer,
        (v_row ->> 'rating')::numeric,
        (v_row ->> 'slope')::integer,
        (v_row ->> 'differential')::numeric
      );
      v_success := v_success + 1;
    EXCEPTION WHEN OTHERS THEN
      v_failed := v_failed + 1;
    END;
  END LOOP;

  RETURN jsonb_build_object(
    'total', v_idx,
    'success', v_success,
    'failed', v_failed
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.import_historical_tournament_9h_scores_by_id_batch(jsonb) TO authenticated;


-- =============================================================================
-- 6. Admin helper: clear all historical tournament scores for re-import
-- =============================================================================
CREATE OR REPLACE FUNCTION public.admin_clear_historical_tournament_scores()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean;
  v_deleted  integer;
BEGIN
  SELECT EXISTS (
    SELECT 1
      FROM public.player_auth_mappings pam
      JOIN public.admins a ON a.player_id = pam.player_id
     WHERE pam.auth_user_id = auth.uid()
  ) INTO v_is_admin;

  IF NOT COALESCE(v_is_admin, false) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authorized');
  END IF;

  DELETE FROM public.historical_tournament_scores;
  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  RETURN jsonb_build_object('success', true, 'deleted', v_deleted);
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_clear_historical_tournament_scores() TO authenticated;
