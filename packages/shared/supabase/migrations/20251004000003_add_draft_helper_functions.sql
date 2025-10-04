-- Helper functions for draft system

-- Function to get which buckets a team has already drafted from
CREATE OR REPLACE FUNCTION get_team_drafted_buckets(
  p_draft_id uuid,
  p_team_id uuid
)
RETURNS integer[]
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN ARRAY(
    SELECT DISTINCT position_bucket
    FROM draft_picks
    WHERE draft_id = p_draft_id
      AND team_id = p_team_id
    ORDER BY position_bucket
  );
END;
$$;

-- Function to get available players for a specific draft round
-- Round 1: Only Bucket 1 players
-- Rounds 2-6: Any bucket that the current team hasn't picked from yet
CREATE OR REPLACE FUNCTION get_available_draft_players(
  p_draft_id uuid,
  p_round_number integer,
  p_team_id uuid DEFAULT NULL
)
RETURNS TABLE (
  player_id uuid,
  player_name text,
  player_index numeric,
  position_bucket integer
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_team_count integer;
  v_bucket_size integer;
  v_drafted_buckets integer[];
BEGIN
  -- Get team count to determine bucket sizes
  SELECT team_count INTO v_team_count
  FROM drafts
  WHERE id = p_draft_id;
  
  v_bucket_size := v_team_count; -- Each bucket has team_count players
  
  -- Get which buckets the team has already drafted from
  IF p_team_id IS NOT NULL AND p_round_number > 1 THEN
    v_drafted_buckets := get_team_drafted_buckets(p_draft_id, p_team_id);
  ELSE
    v_drafted_buckets := ARRAY[]::integer[];
  END IF;
  
  RETURN QUERY
  WITH all_players_ranked AS (
    -- First, rank ALL active players to establish permanent bucket assignments
    SELECT 
      p.id,
      p.name,
      p.index,
      CEILING(ROW_NUMBER() OVER (ORDER BY p.index ASC)::numeric / v_bucket_size) AS bucket
    FROM players p
    WHERE p.is_active = true
  ),
  available_players AS (
    -- Then filter to only show undrafted players
    SELECT 
      apr.id,
      apr.name,
      apr.index,
      apr.bucket
    FROM all_players_ranked apr
    WHERE NOT EXISTS (
      SELECT 1 
      FROM draft_picks dp 
      WHERE dp.draft_id = p_draft_id 
        AND dp.player_id = apr.id
    )
  )
  SELECT 
    ap.id AS player_id,
    ap.name AS player_name,
    ap.index AS player_index,
    ap.bucket::integer AS position_bucket
  FROM available_players ap
  WHERE 
    -- Round 1: Only bucket 1
    (p_round_number = 1 AND ap.bucket = 1)
    OR
    -- Rounds 2-6: Any bucket not already drafted by this team
    (p_round_number > 1 AND ap.bucket NOT IN (SELECT unnest(v_drafted_buckets)))
  ORDER BY ap.bucket ASC, ap.index ASC;
END;
$$;

COMMENT ON FUNCTION get_available_draft_players IS 
  'Returns available players for drafting. Round 1 only shows Bucket 1. Rounds 2-6 show all buckets except those already picked by the team.';
