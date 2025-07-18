-- Fix scores table schema by ensuring match_id column exists
-- This migration handles the case where the scores table might be missing the match_id column
-- or might have it under a different name

-- First, check if match_id column exists in scores table
DO $$
BEGIN
  -- If match_id column doesn't exist, add it
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_name = 'scores'
    AND column_name = 'match_id'
  ) THEN
    -- Check if there might be an alternative column that serves the same purpose
    -- (like player_match_id or similar)
    IF EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_name = 'scores'
      AND column_name = 'player_match_id'
    ) THEN
      -- Rename player_match_id to match_id for consistency
      ALTER TABLE scores RENAME COLUMN player_match_id TO match_id;
      RAISE NOTICE 'Renamed player_match_id column to match_id in scores table';
    ELSE
      -- Add match_id column if no alternative exists
      ALTER TABLE scores ADD COLUMN match_id UUID;
      RAISE NOTICE 'Added match_id column to scores table';
      
      -- Add foreign key constraint to matches table
      ALTER TABLE scores 
      ADD CONSTRAINT scores_match_id_fkey 
      FOREIGN KEY (match_id) 
      REFERENCES matches(id);
      
      -- Update existing records if possible (using player_match table as reference)
      -- This is a best-effort update and may need manual review
      UPDATE scores s
      SET match_id = pm.match_id
      FROM player_matches pm
      WHERE s.player_id = pm.player_id
      AND s.match_id IS NULL;
    END IF;
  ELSE
    RAISE NOTICE 'match_id column already exists in scores table';
  END IF;
END $$;

-- Ensure the get_player_match_scores RPC function is updated to use the correct column
CREATE OR REPLACE FUNCTION public.get_player_match_scores(
  p_player_match_id UUID
) RETURNS TABLE (
  id UUID,
  match_id UUID,
  player_id UUID,
  hole_number INTEGER,
  gross_score INTEGER,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ
) LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  -- Get the match_id and player_id from player_matches
  DECLARE
    v_match_id UUID;
    v_player_id UUID;
  BEGIN
    SELECT match_id, player_id INTO v_match_id, v_player_id
    FROM player_matches
    WHERE id = p_player_match_id;
    
    -- Return scores using match_id and player_id
    RETURN QUERY
    SELECT 
      s.id,
      s.match_id,
      s.player_id,
      s.hole_number,
      s.gross_score,
      s.created_at,
      s.updated_at
    FROM 
      scores s
    WHERE 
      s.match_id = v_match_id AND s.player_id = v_player_id
    ORDER BY 
      s.hole_number;
    
    -- If no scores found, an empty set is returned by default
  END;
END;
$$;

-- Grant access to the function
GRANT EXECUTE ON FUNCTION public.get_player_match_scores TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_player_match_scores TO service_role;
