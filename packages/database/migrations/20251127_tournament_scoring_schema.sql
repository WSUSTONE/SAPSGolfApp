-- Migration: Tournament Scoring Schema for Individual and Team Formats
-- This migration creates/updates tables to support both individual tournament rounds
-- and Team Cup session matches with various formats (scramble, best ball, singles)

-- ============================================================================
-- 1. tournament_hole_scores - Unified hole-by-hole score storage
-- ============================================================================
-- Stores individual hole scores for any tournament context (rounds or session matches)

CREATE TABLE IF NOT EXISTS public.tournament_hole_scores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  
  -- Context: Either a tournament round OR a session match (one must be set)
  tournament_id uuid NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  tournament_round_id uuid REFERENCES public.tournament_rounds(id) ON DELETE CASCADE,
  session_match_id uuid REFERENCES public.tournament_session_matches(id) ON DELETE CASCADE,
  
  -- Player info
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  tournament_player_id uuid REFERENCES public.tournament_players(id) ON DELETE SET NULL,
  
  -- Team context (for team formats)
  team_id uuid REFERENCES public.tournament_teams(id) ON DELETE SET NULL,
  team_side text CHECK (team_side IN ('home', 'away')), -- Which side in a session match
  
  -- Score data
  hole_number integer NOT NULL CHECK (hole_number BETWEEN 1 AND 18),
  gross_score integer CHECK (gross_score > 0 AND gross_score <= 20),
  net_score integer, -- Calculated: gross - strokes received on this hole
  strokes_received integer DEFAULT 0, -- Handicap strokes on this hole
  
  -- For formats where team score differs from individual (e.g., scramble)
  is_team_score boolean DEFAULT false, -- True if this represents the team's score (scramble)
  
  -- Audit
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  
  -- Constraints
  CONSTRAINT tournament_hole_scores_context_check 
    CHECK (tournament_round_id IS NOT NULL OR session_match_id IS NOT NULL),
  CONSTRAINT tournament_hole_scores_unique_round 
    UNIQUE NULLS NOT DISTINCT (tournament_round_id, player_id, hole_number),
  CONSTRAINT tournament_hole_scores_unique_session 
    UNIQUE NULLS NOT DISTINCT (session_match_id, player_id, hole_number, is_team_score)
);

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_tournament_hole_scores_round 
  ON public.tournament_hole_scores(tournament_round_id) WHERE tournament_round_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_tournament_hole_scores_session 
  ON public.tournament_hole_scores(session_match_id) WHERE session_match_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_tournament_hole_scores_player 
  ON public.tournament_hole_scores(player_id);
CREATE INDEX IF NOT EXISTS idx_tournament_hole_scores_tournament 
  ON public.tournament_hole_scores(tournament_id);

-- Trigger for updated_at
CREATE OR REPLACE TRIGGER trg_tournament_hole_scores_updated_at
  BEFORE UPDATE ON public.tournament_hole_scores
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 2. tournament_match_results - Results for session matches
-- ============================================================================
-- Stores the outcome of each session match (who won, points awarded)

CREATE TABLE IF NOT EXISTS public.tournament_match_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  
  -- Link to session match
  session_match_id uuid NOT NULL UNIQUE REFERENCES public.tournament_session_matches(id) ON DELETE CASCADE,
  tournament_id uuid NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  
  -- Match format context
  match_format text NOT NULL, -- scramble, best_ball, singles, foursomes, etc.
  handicap_format text NOT NULL, -- individual, best_ball, scramble
  
  -- Home team results
  home_team_id uuid NOT NULL REFERENCES public.tournament_teams(id) ON DELETE CASCADE,
  home_team_gross integer, -- Total gross score
  home_team_net integer, -- Total net score (after handicap)
  home_team_handicap numeric(5,2), -- Team handicap used (for scramble)
  
  -- Away team results
  away_team_id uuid NOT NULL REFERENCES public.tournament_teams(id) ON DELETE CASCADE,
  away_team_gross integer,
  away_team_net integer,
  away_team_handicap numeric(5,2),
  
  -- Match outcome
  winning_team_id uuid REFERENCES public.tournament_teams(id), -- NULL if tie
  home_team_points numeric(5,2) NOT NULL DEFAULT 0,
  away_team_points numeric(5,2) NOT NULL DEFAULT 0,
  points_available numeric(5,2) NOT NULL DEFAULT 1, -- Total points for this match
  
  -- Status
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'cancelled')),
  completed_at timestamptz,
  
  -- Additional data
  notes text,
  metadata jsonb DEFAULT '{}', -- For format-specific details
  
  -- Audit
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_tournament_match_results_tournament 
  ON public.tournament_match_results(tournament_id);
CREATE INDEX IF NOT EXISTS idx_tournament_match_results_status 
  ON public.tournament_match_results(status);

-- Trigger for updated_at
CREATE OR REPLACE TRIGGER trg_tournament_match_results_updated_at
  BEFORE UPDATE ON public.tournament_match_results
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 3. tournament_player_match_scores - Per-player summary for session matches
-- ============================================================================
-- Stores each player's individual contribution to a session match

CREATE TABLE IF NOT EXISTS public.tournament_player_match_scores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  
  -- Links
  session_match_id uuid NOT NULL REFERENCES public.tournament_session_matches(id) ON DELETE CASCADE,
  tournament_id uuid NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  tournament_player_id uuid REFERENCES public.tournament_players(id) ON DELETE SET NULL,
  team_id uuid REFERENCES public.tournament_teams(id) ON DELETE SET NULL,
  team_side text NOT NULL CHECK (team_side IN ('home', 'away')),
  
  -- Handicap info (snapshot at time of match)
  handicap_index numeric(4,1), -- Player's index
  adjusted_handicap integer, -- After format adjustment (85% for best ball, etc.)
  adjustment_percentage numeric(4,2), -- 1.0, 0.85, 0.35, 0.15, etc.
  course_handicap integer, -- Final course handicap for this tee
  
  -- Tee info (snapshot)
  tee_id uuid REFERENCES public.tees(id),
  tee_name text,
  tee_slope integer,
  tee_rating numeric(4,1),
  
  -- Scores
  gross_total integer,
  net_total integer,
  
  -- Points (for formats where individual points matter)
  points_earned numeric(5,2) DEFAULT 0,
  
  -- Audit
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  
  -- Constraints
  CONSTRAINT tournament_player_match_scores_unique 
    UNIQUE (session_match_id, player_id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_tournament_player_match_scores_session 
  ON public.tournament_player_match_scores(session_match_id);
CREATE INDEX IF NOT EXISTS idx_tournament_player_match_scores_player 
  ON public.tournament_player_match_scores(player_id);
CREATE INDEX IF NOT EXISTS idx_tournament_player_match_scores_tournament 
  ON public.tournament_player_match_scores(tournament_id);

-- Trigger for updated_at
CREATE OR REPLACE TRIGGER trg_tournament_player_match_scores_updated_at
  BEFORE UPDATE ON public.tournament_player_match_scores
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 4. RLS Policies
-- ============================================================================

ALTER TABLE public.tournament_hole_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_match_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_player_match_scores ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist (for idempotent migration)
DROP POLICY IF EXISTS "Authenticated users can read tournament_hole_scores" ON public.tournament_hole_scores;
DROP POLICY IF EXISTS "Authenticated users can read tournament_match_results" ON public.tournament_match_results;
DROP POLICY IF EXISTS "Authenticated users can read tournament_player_match_scores" ON public.tournament_player_match_scores;
DROP POLICY IF EXISTS "Authenticated users can write tournament_hole_scores" ON public.tournament_hole_scores;
DROP POLICY IF EXISTS "Authenticated users can write tournament_match_results" ON public.tournament_match_results;
DROP POLICY IF EXISTS "Authenticated users can write tournament_player_match_scores" ON public.tournament_player_match_scores;
DROP POLICY IF EXISTS "Service role has full access to tournament_hole_scores" ON public.tournament_hole_scores;
DROP POLICY IF EXISTS "Service role has full access to tournament_match_results" ON public.tournament_match_results;
DROP POLICY IF EXISTS "Service role has full access to tournament_player_match_scores" ON public.tournament_player_match_scores;

-- Read access for authenticated users
CREATE POLICY "Authenticated users can read tournament_hole_scores"
  ON public.tournament_hole_scores FOR SELECT TO authenticated USING (true);

CREATE POLICY "Authenticated users can read tournament_match_results"
  ON public.tournament_match_results FOR SELECT TO authenticated USING (true);

CREATE POLICY "Authenticated users can read tournament_player_match_scores"
  ON public.tournament_player_match_scores FOR SELECT TO authenticated USING (true);

-- Write access for authenticated users (INSERT, UPDATE, DELETE)
CREATE POLICY "Authenticated users can write tournament_hole_scores"
  ON public.tournament_hole_scores FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Authenticated users can write tournament_match_results"
  ON public.tournament_match_results FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Authenticated users can write tournament_player_match_scores"
  ON public.tournament_player_match_scores FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Service role has full access
CREATE POLICY "Service role has full access to tournament_hole_scores"
  ON public.tournament_hole_scores FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "Service role has full access to tournament_match_results"
  ON public.tournament_match_results FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "Service role has full access to tournament_player_match_scores"
  ON public.tournament_player_match_scores FOR ALL TO service_role USING (true) WITH CHECK (true);

-- ============================================================================
-- 5. Helper function to save session match scores
-- ============================================================================

CREATE OR REPLACE FUNCTION public.save_session_match_scores(
  p_session_match_id uuid,
  p_player_scores jsonb -- Array of { player_id, hole_scores: { 1: 4, 2: 5, ... }, gross_total, net_total }
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_match record;
  v_player jsonb;
  v_hole_number integer;
  v_score integer;
BEGIN
  -- Get match info
  SELECT * INTO v_match 
  FROM public.tournament_session_matches 
  WHERE id = p_session_match_id;
  
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Session match not found');
  END IF;
  
  -- Process each player's scores
  FOR v_player IN SELECT * FROM jsonb_array_elements(p_player_scores)
  LOOP
    -- Upsert player match score summary
    INSERT INTO public.tournament_player_match_scores (
      session_match_id, tournament_id, player_id, team_side,
      gross_total, net_total
    ) VALUES (
      p_session_match_id,
      v_match.tournament_id,
      (v_player->>'player_id')::uuid,
      v_player->>'team_side',
      (v_player->>'gross_total')::integer,
      (v_player->>'net_total')::integer
    )
    ON CONFLICT (session_match_id, player_id) DO UPDATE SET
      gross_total = EXCLUDED.gross_total,
      net_total = EXCLUDED.net_total,
      updated_at = now();
    
    -- Upsert hole-by-hole scores
    FOR v_hole_number, v_score IN 
      SELECT (key)::integer, (value)::integer 
      FROM jsonb_each_text(v_player->'hole_scores')
    LOOP
      INSERT INTO public.tournament_hole_scores (
        tournament_id, session_match_id, player_id,
        team_side, hole_number, gross_score
      ) VALUES (
        v_match.tournament_id,
        p_session_match_id,
        (v_player->>'player_id')::uuid,
        v_player->>'team_side',
        v_hole_number,
        v_score
      )
      ON CONFLICT (session_match_id, player_id, hole_number, is_team_score) DO UPDATE SET
        gross_score = EXCLUDED.gross_score,
        updated_at = now();
    END LOOP;
  END LOOP;
  
  RETURN jsonb_build_object('success', true);
END;
$$;

-- ============================================================================
-- 6. Update db-schema.md documentation
-- ============================================================================
-- Note: This comment serves as a reminder to update the schema documentation
-- with the new tables after running this migration.

COMMENT ON TABLE public.tournament_hole_scores IS 
  'Unified hole-by-hole score storage for tournament rounds and session matches';
COMMENT ON TABLE public.tournament_match_results IS 
  'Results and outcomes for Team Cup session matches';
COMMENT ON TABLE public.tournament_player_match_scores IS 
  'Per-player score summaries for session matches with handicap snapshots';
