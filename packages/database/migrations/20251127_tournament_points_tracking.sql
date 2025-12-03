-- Migration: Tournament Points Tracking and Win Conditions
-- Adds points-to-win targets per team and cumulative points tracking

-- ============================================================================
-- 1. Add points_to_win to tournament_teams
-- ============================================================================
-- Each team can have a different target (e.g., defending champ needs 14, challenger needs 15)

ALTER TABLE public.tournament_teams
  ADD COLUMN IF NOT EXISTS points_to_win numeric(5,2) DEFAULT NULL;

ALTER TABLE public.tournament_teams
  ADD COLUMN IF NOT EXISTS is_defending_champion boolean DEFAULT false;

ALTER TABLE public.tournament_teams
  ADD COLUMN IF NOT EXISTS current_points numeric(6,2) DEFAULT 0;

COMMENT ON COLUMN public.tournament_teams.points_to_win IS 
  'Points needed for this team to win the tournament (e.g., 15 for challenger, 14 for defending champ)';
COMMENT ON COLUMN public.tournament_teams.is_defending_champion IS 
  'True if this team won the previous year and gets the advantage in ties';
COMMENT ON COLUMN public.tournament_teams.current_points IS 
  'Running total of points earned in this tournament';

-- ============================================================================
-- 2. Add total_points_available to tournament_team_configs
-- ============================================================================
-- Total points available in the tournament (e.g., 28 for a typical Ryder Cup)

ALTER TABLE public.tournament_team_configs
  ADD COLUMN IF NOT EXISTS total_points_available numeric(5,2) DEFAULT NULL;

ALTER TABLE public.tournament_team_configs
  ADD COLUMN IF NOT EXISTS default_points_to_win numeric(5,2) DEFAULT NULL;

ALTER TABLE public.tournament_team_configs
  ADD COLUMN IF NOT EXISTS defending_champion_advantage numeric(5,2) DEFAULT 0;

ALTER TABLE public.tournament_team_configs
  ADD COLUMN IF NOT EXISTS last_champion text DEFAULT NULL;

COMMENT ON COLUMN public.tournament_team_configs.total_points_available IS 
  'Total points available across all matches in the tournament';
COMMENT ON COLUMN public.tournament_team_configs.default_points_to_win IS 
  'Default points needed to win (challenger target)';
COMMENT ON COLUMN public.tournament_team_configs.defending_champion_advantage IS 
  'Points advantage for defending champion (e.g., 0.5 means they need 0.5 fewer points)';
COMMENT ON COLUMN public.tournament_team_configs.last_champion IS 
  'Name of last year''s champion team (for reference when setting up teams)';

-- ============================================================================
-- 3. Fix tournament_player_points unique constraint for session_match_id
-- ============================================================================
-- The current constraint uses tournament_session_id, but we track per match

-- Drop old constraint if exists
ALTER TABLE public.tournament_player_points
  DROP CONSTRAINT IF EXISTS tournament_player_points_tournament_id_player_id_tournament_key;

-- Add new constraint for session_match_id
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conname = 'tournament_player_points_match_unique'
  ) THEN
    ALTER TABLE public.tournament_player_points
      ADD CONSTRAINT tournament_player_points_match_unique 
      UNIQUE (tournament_id, player_id, session_match_id, points_source);
  END IF;
END $$;

-- ============================================================================
-- 4. Function to update team current_points after match result
-- ============================================================================

CREATE OR REPLACE FUNCTION public.update_tournament_team_points()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- Update home team points
  UPDATE public.tournament_teams
  SET current_points = COALESCE((
    SELECT SUM(home_team_points)
    FROM public.tournament_match_results
    WHERE tournament_id = NEW.tournament_id
      AND home_team_id = tournament_teams.id
      AND status = 'completed'
  ), 0) + COALESCE((
    SELECT SUM(away_team_points)
    FROM public.tournament_match_results
    WHERE tournament_id = NEW.tournament_id
      AND away_team_id = tournament_teams.id
      AND status = 'completed'
  ), 0)
  WHERE id = NEW.home_team_id;

  -- Update away team points
  UPDATE public.tournament_teams
  SET current_points = COALESCE((
    SELECT SUM(home_team_points)
    FROM public.tournament_match_results
    WHERE tournament_id = NEW.tournament_id
      AND home_team_id = tournament_teams.id
      AND status = 'completed'
  ), 0) + COALESCE((
    SELECT SUM(away_team_points)
    FROM public.tournament_match_results
    WHERE tournament_id = NEW.tournament_id
      AND away_team_id = tournament_teams.id
      AND status = 'completed'
  ), 0)
  WHERE id = NEW.away_team_id;

  RETURN NEW;
END;
$$;

-- Create trigger on tournament_match_results
DROP TRIGGER IF EXISTS trg_update_team_points ON public.tournament_match_results;
CREATE TRIGGER trg_update_team_points
  AFTER INSERT OR UPDATE ON public.tournament_match_results
  FOR EACH ROW
  EXECUTE FUNCTION public.update_tournament_team_points();

-- ============================================================================
-- 5. Function to get tournament standings
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_tournament_standings(p_tournament_id uuid)
RETURNS TABLE (
  team_id uuid,
  team_name text,
  current_points numeric,
  points_to_win numeric,
  is_defending_champion boolean,
  matches_played bigint,
  matches_won bigint,
  matches_tied bigint,
  matches_lost bigint,
  has_clinched boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    tt.id as team_id,
    tt.name as team_name,
    COALESCE(tt.current_points, 0) as current_points,
    tt.points_to_win,
    COALESCE(tt.is_defending_champion, false) as is_defending_champion,
    COALESCE(stats.matches_played, 0) as matches_played,
    COALESCE(stats.matches_won, 0) as matches_won,
    COALESCE(stats.matches_tied, 0) as matches_tied,
    COALESCE(stats.matches_lost, 0) as matches_lost,
    CASE 
      WHEN tt.points_to_win IS NOT NULL AND tt.current_points >= tt.points_to_win THEN true
      ELSE false
    END as has_clinched
  FROM public.tournament_teams tt
  LEFT JOIN LATERAL (
    SELECT 
      COUNT(*) as matches_played,
      COUNT(*) FILTER (WHERE 
        (tmr.home_team_id = tt.id AND tmr.home_team_points > tmr.away_team_points) OR
        (tmr.away_team_id = tt.id AND tmr.away_team_points > tmr.home_team_points)
      ) as matches_won,
      COUNT(*) FILTER (WHERE tmr.home_team_points = tmr.away_team_points) as matches_tied,
      COUNT(*) FILTER (WHERE 
        (tmr.home_team_id = tt.id AND tmr.home_team_points < tmr.away_team_points) OR
        (tmr.away_team_id = tt.id AND tmr.away_team_points < tmr.home_team_points)
      ) as matches_lost
    FROM public.tournament_match_results tmr
    WHERE tmr.tournament_id = p_tournament_id
      AND tmr.status = 'completed'
      AND (tmr.home_team_id = tt.id OR tmr.away_team_id = tt.id)
  ) stats ON true
  WHERE tt.tournament_id = p_tournament_id
  ORDER BY tt.current_points DESC;
END;
$$;

-- Grant execute to authenticated users
GRANT EXECUTE ON FUNCTION public.get_tournament_standings(uuid) TO authenticated;

-- ============================================================================
-- 6. RLS for tournament_player_points (if not already set)
-- ============================================================================

ALTER TABLE public.tournament_player_points ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can read tournament_player_points" ON public.tournament_player_points;
DROP POLICY IF EXISTS "Authenticated users can write tournament_player_points" ON public.tournament_player_points;

CREATE POLICY "Authenticated users can read tournament_player_points"
  ON public.tournament_player_points FOR SELECT TO authenticated USING (true);

CREATE POLICY "Authenticated users can write tournament_player_points"
  ON public.tournament_player_points FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- ============================================================================
-- 7. Update upsert_tournament_team_config to include points-to-win fields
-- ============================================================================

-- Drop old function signatures to avoid overload conflicts
DROP FUNCTION IF EXISTS public.upsert_tournament_team_config(uuid, integer, integer, text, jsonb, boolean, text);
DROP FUNCTION IF EXISTS public.upsert_tournament_team_config(uuid, integer, integer, text, jsonb, boolean, text, numeric, numeric, numeric);

CREATE OR REPLACE FUNCTION public.upsert_tournament_team_config(
  p_tournament_id uuid,
  p_team_size integer,
  p_total_teams integer DEFAULT 2,
  p_roster_type text DEFAULT 'fixed',
  p_points_rule jsonb DEFAULT '{}'::jsonb,
  p_allow_substitutions boolean DEFAULT false,
  p_notes text DEFAULT NULL,
  p_total_points_available numeric DEFAULT NULL,
  p_default_points_to_win numeric DEFAULT NULL,
  p_defending_champion_advantage numeric DEFAULT 0,
  p_last_champion text DEFAULT NULL
)
RETURNS public.tournament_team_configs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_config public.tournament_team_configs;
BEGIN
  INSERT INTO public.tournament_team_configs (
    tournament_id,
    team_size,
    total_teams,
    roster_type,
    points_rule,
    allow_substitutions,
    notes,
    total_points_available,
    default_points_to_win,
    defending_champion_advantage,
    last_champion
  )
  VALUES (
    p_tournament_id,
    p_team_size,
    p_total_teams,
    p_roster_type,
    COALESCE(p_points_rule, '{}'::jsonb),
    COALESCE(p_allow_substitutions, false),
    p_notes,
    p_total_points_available,
    p_default_points_to_win,
    COALESCE(p_defending_champion_advantage, 0),
    p_last_champion
  )
  ON CONFLICT (tournament_id) DO UPDATE SET
    team_size = EXCLUDED.team_size,
    total_teams = EXCLUDED.total_teams,
    roster_type = EXCLUDED.roster_type,
    points_rule = EXCLUDED.points_rule,
    allow_substitutions = EXCLUDED.allow_substitutions,
    notes = EXCLUDED.notes,
    total_points_available = EXCLUDED.total_points_available,
    default_points_to_win = EXCLUDED.default_points_to_win,
    defending_champion_advantage = EXCLUDED.defending_champion_advantage,
    last_champion = EXCLUDED.last_champion,
    updated_at = timezone('utc', now())
  RETURNING * INTO v_config;

  RETURN v_config;
END;
$$;

GRANT EXECUTE ON FUNCTION public.upsert_tournament_team_config(
  uuid, integer, integer, text, jsonb, boolean, text, numeric, numeric, numeric, text
) TO authenticated;

-- ============================================================================
-- 8. Update create_tournament_team to include points-to-win fields
-- ============================================================================

CREATE OR REPLACE FUNCTION public.create_tournament_team(
  p_tournament_id uuid,
  p_name text,
  p_position integer DEFAULT NULL,
  p_points_to_win numeric DEFAULT NULL,
  p_is_defending_champion boolean DEFAULT false
)
RETURNS public.tournament_teams
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_team public.tournament_teams;
BEGIN
  INSERT INTO public.tournament_teams (
    tournament_id,
    name,
    position,
    points_to_win,
    is_defending_champion,
    current_points
  )
  VALUES (
    p_tournament_id,
    p_name,
    p_position,
    p_points_to_win,
    COALESCE(p_is_defending_champion, false),
    0
  )
  RETURNING * INTO v_team;

  RETURN v_team;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_tournament_team(uuid, text, integer, numeric, boolean) TO authenticated;

-- ============================================================================
-- 9. Update update_tournament_team to include points-to-win fields
-- ============================================================================

CREATE OR REPLACE FUNCTION public.update_tournament_team(
  p_team_id uuid,
  p_name text DEFAULT NULL,
  p_position integer DEFAULT NULL,
  p_points_to_win numeric DEFAULT NULL,
  p_is_defending_champion boolean DEFAULT NULL
)
RETURNS public.tournament_teams
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_team public.tournament_teams;
BEGIN
  UPDATE public.tournament_teams
  SET
    name = COALESCE(p_name, name),
    position = COALESCE(p_position, position),
    points_to_win = CASE WHEN p_points_to_win IS NOT NULL THEN p_points_to_win ELSE points_to_win END,
    is_defending_champion = CASE WHEN p_is_defending_champion IS NOT NULL THEN p_is_defending_champion ELSE is_defending_champion END,
    updated_at = timezone('utc', now())
  WHERE id = p_team_id
  RETURNING * INTO v_team;

  RETURN v_team;
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_tournament_team(uuid, text, integer, numeric, boolean) TO authenticated;
