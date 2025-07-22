-- Add player_hcp and opponent_hcp columns to player_matches table
-- These columns store the integer handicap values used for stroke calculations in match play

-- Check if columns already exist before adding them
DO $$ 
BEGIN
    -- Add player_hcp column if it doesn't exist
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'player_matches' 
        AND column_name = 'player_hcp'
    ) THEN
        ALTER TABLE player_matches ADD COLUMN player_hcp integer;
        COMMENT ON COLUMN player_matches.player_hcp IS 'Player handicap for this specific match (integer)';
    END IF;

    -- Add opponent_hcp column if it doesn't exist
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'player_matches' 
        AND column_name = 'opponent_hcp'
    ) THEN
        ALTER TABLE player_matches ADD COLUMN opponent_hcp integer;
        COMMENT ON COLUMN player_matches.opponent_hcp IS 'Opponent handicap for this specific match (integer)';
    END IF;
END $$;

-- Populate the new columns with rounded handicap index values from players table
-- This provides initial values until they are set properly during match setup
UPDATE player_matches 
SET 
    player_hcp = COALESCE(player_hcp, (
        SELECT ROUND(p.handicap_index)::integer 
        FROM players p 
        WHERE p.id = player_matches.player_id
    )),
    opponent_hcp = COALESCE(opponent_hcp, (
        SELECT ROUND(p.handicap_index)::integer 
        FROM players p 
        WHERE p.id = player_matches.opponent_id
    ))
WHERE player_hcp IS NULL OR opponent_hcp IS NULL;
