-- Add missing position column to team_players table
-- This column is needed for draft system to assign player positions within teams

-- Add the position column if it doesn't exist
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 
        FROM information_schema.columns 
        WHERE table_name = 'team_players' 
        AND column_name = 'position'
    ) THEN
        -- First add column as nullable to handle existing data
        ALTER TABLE team_players 
        ADD COLUMN position INTEGER;
        
        -- Update existing records to have position 1
        UPDATE team_players 
        SET position = 1 
        WHERE position IS NULL;
        
        -- Now make it NOT NULL
        ALTER TABLE team_players 
        ALTER COLUMN position SET NOT NULL;
        
        -- Add comment for clarity
        COMMENT ON COLUMN team_players.position IS 'Player''s position within team (1-6 for draft purposes)';
    END IF;
END
$$;

-- Create indexes for better performance if they don't exist
CREATE INDEX IF NOT EXISTS idx_team_players_team_position 
ON team_players (team_id, position);

CREATE INDEX IF NOT EXISTS idx_team_players_player_id 
ON team_players (player_id);
