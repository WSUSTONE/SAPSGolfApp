-- =============================================================================
-- tournament_round_results: Pre-computed per-player per-round aggregates
-- Populated by trigger on tournament_scores, makes handicap differential
-- lookups trivial and supports year-over-year tournament history queries.
-- =============================================================================

-- 1. Create the table
CREATE TABLE IF NOT EXISTS public.tournament_round_results (
  id                uuid        NOT NULL DEFAULT gen_random_uuid(),
  tournament_id     uuid        NOT NULL,
  season_id         uuid        NULL,
  round_id          uuid        NOT NULL,
  player_id         uuid        NOT NULL,
  tee_id            uuid        NULL,
  tee_name          text        NULL,
  tee_rating        numeric(4,1) NULL,
  tee_slope         integer     NULL,
  gross_total       integer     NULL,
  net_total         integer     NULL,
  holes_completed   integer     NOT NULL DEFAULT 0,
  differential      numeric(6,2) NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT tournament_round_results_pkey PRIMARY KEY (id),
  CONSTRAINT tournament_round_results_unique UNIQUE (round_id, player_id),

  CONSTRAINT tournament_round_results_tournament_id_fkey
    FOREIGN KEY (tournament_id) REFERENCES public.tournaments(id) ON DELETE CASCADE,
  CONSTRAINT tournament_round_results_season_id_fkey
    FOREIGN KEY (season_id) REFERENCES public.seasons(id) ON DELETE CASCADE,
  CONSTRAINT tournament_round_results_round_id_fkey
    FOREIGN KEY (round_id) REFERENCES public.tournament_rounds(id) ON DELETE CASCADE,
  CONSTRAINT tournament_round_results_player_id_fkey
    FOREIGN KEY (player_id) REFERENCES public.players(id) ON DELETE CASCADE,
  CONSTRAINT tournament_round_results_tee_id_fkey
    FOREIGN KEY (tee_id) REFERENCES public.tees(id) ON DELETE SET NULL
);

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_trr_player_season
  ON public.tournament_round_results(player_id, season_id);
CREATE INDEX IF NOT EXISTS idx_trr_tournament
  ON public.tournament_round_results(tournament_id);
CREATE INDEX IF NOT EXISTS idx_trr_season
  ON public.tournament_round_results(season_id);

-- Auto-update updated_at
CREATE TRIGGER trg_tournament_round_results_updated_at
  BEFORE UPDATE ON public.tournament_round_results
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();


-- =============================================================================
-- 2. Trigger function: upsert tournament_round_results when tournament_scores change
-- =============================================================================
CREATE OR REPLACE FUNCTION public.trg_upsert_tournament_round_result()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_round_id        uuid;
  v_tournament_id   uuid;
  v_player_id       uuid;
  v_season_id       uuid;
  v_course_id       uuid;
  v_tee_id          uuid;
  v_tee_name        text;
  v_tee_rating      numeric(4,1);
  v_tee_slope       integer;
  v_gross_total     integer;
  v_holes_completed integer;
  v_differential    numeric(6,2);
BEGIN
  -- Determine which row to act on (NEW for INSERT/UPDATE, OLD for DELETE)
  IF TG_OP = 'DELETE' THEN
    v_round_id      := OLD.round_id;
    v_tournament_id := OLD.tournament_id;
    v_player_id     := OLD.player_id;
  ELSE
    v_round_id      := NEW.round_id;
    v_tournament_id := NEW.tournament_id;
    v_player_id     := NEW.player_id;
  END IF;

  -- Get season_id and course_id from the tournament
  SELECT t.season_id, t.course_id
    INTO v_season_id, v_course_id
    FROM public.tournaments t
   WHERE t.id = v_tournament_id;

  -- Resolve the player's tee for this course:
  -- 1) Use player_season_tee_preferences if set for this season
  -- 2) Fall back to Blue tee on the course
  SELECT te.id, te.name, te.rating, te.slope
    INTO v_tee_id, v_tee_name, v_tee_rating, v_tee_slope
    FROM public.player_season_tee_preferences ptp
    JOIN public.tees te
      ON te.course_id = v_course_id
     AND lower(te.name) = lower(ptp.preferred_tee_name)
   WHERE ptp.player_id = v_player_id
     AND ptp.season_id = v_season_id
   LIMIT 1;

  -- Fall back to Blue tee if no preference found
  IF v_tee_id IS NULL THEN
    SELECT te.id, te.name, te.rating, te.slope
      INTO v_tee_id, v_tee_name, v_tee_rating, v_tee_slope
      FROM public.tees te
     WHERE te.course_id = v_course_id
       AND lower(te.name) = 'blue'
     LIMIT 1;
  END IF;

  -- Sum the current hole scores for this player+round
  SELECT COALESCE(SUM(ts.score), 0)::integer,
         COUNT(ts.hole_number)::integer
    INTO v_gross_total, v_holes_completed
    FROM public.tournament_scores ts
   WHERE ts.round_id = v_round_id
     AND ts.player_id = v_player_id;

  -- If no scores remain (all deleted), remove the result row
  IF v_holes_completed = 0 THEN
    DELETE FROM public.tournament_round_results
     WHERE round_id = v_round_id AND player_id = v_player_id;
    RETURN COALESCE(NEW, OLD);
  END IF;

  -- Compute 18-hole differential only for complete rounds
  IF v_holes_completed = 18
     AND v_tee_slope IS NOT NULL AND v_tee_slope > 0
     AND v_tee_rating IS NOT NULL THEN
    v_differential := ROUND((v_gross_total - v_tee_rating) * 113.0 / v_tee_slope, 2);
  ELSE
    v_differential := NULL;
  END IF;

  -- Upsert the result
  INSERT INTO public.tournament_round_results (
    tournament_id, season_id, round_id, player_id,
    tee_id, tee_name, tee_rating, tee_slope,
    gross_total, holes_completed, differential
  ) VALUES (
    v_tournament_id, v_season_id, v_round_id, v_player_id,
    v_tee_id, v_tee_name, v_tee_rating, v_tee_slope,
    v_gross_total, v_holes_completed, v_differential
  )
  ON CONFLICT (round_id, player_id) DO UPDATE SET
    tournament_id   = EXCLUDED.tournament_id,
    season_id       = EXCLUDED.season_id,
    tee_id          = EXCLUDED.tee_id,
    tee_name        = EXCLUDED.tee_name,
    tee_rating      = EXCLUDED.tee_rating,
    tee_slope       = EXCLUDED.tee_slope,
    gross_total     = EXCLUDED.gross_total,
    holes_completed = EXCLUDED.holes_completed,
    differential    = EXCLUDED.differential,
    updated_at      = now();

  RETURN COALESCE(NEW, OLD);
END;
$$;

-- Attach trigger to tournament_scores
DROP TRIGGER IF EXISTS trg_tournament_scores_upsert_round_result ON public.tournament_scores;
CREATE TRIGGER trg_tournament_scores_upsert_round_result
  AFTER INSERT OR UPDATE OR DELETE ON public.tournament_scores
  FOR EACH ROW EXECUTE FUNCTION public.trg_upsert_tournament_round_result();


-- =============================================================================
-- 3. Simplified get_player_tournament_differentials using the new table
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
  v_last_m integer;
  v_best_n integer;
BEGIN
  -- Pull season config
  SELECT s.handicap_tournament_last_m,
         s.handicap_tournament_best_n
    INTO v_last_m, v_best_n
    FROM public.seasons s
   WHERE s.id = p_season_id;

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
    WHERE rr.player_id      = p_player_id
      AND rr.season_id      = p_season_id
      AND rr.holes_completed = 18
      AND rr.differential   IS NOT NULL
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
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_tournament_differentials(uuid, uuid) TO authenticated;


-- =============================================================================
-- 4. RLS policies
-- =============================================================================
ALTER TABLE public.tournament_round_results ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can read tournament round results"
  ON public.tournament_round_results FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Service role full access to tournament round results"
  ON public.tournament_round_results FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);
