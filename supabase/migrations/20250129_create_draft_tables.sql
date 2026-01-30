-- Create draft system tables if they don't exist
-- This migration creates the tables needed for the draft system

-- Create drafts table
CREATE TABLE IF NOT EXISTS drafts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id UUID NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
  team_count INTEGER NOT NULL CHECK (team_count IN (8, 12, 16)),
  status TEXT NOT NULL CHECK (status IN ('setup', 'scheduled', 'in_progress', 'completed', 'cancelled')),
  current_round INTEGER NOT NULL DEFAULT 1,
  current_pick_index INTEGER NOT NULL DEFAULT 0,
  snake_direction TEXT NOT NULL DEFAULT 'forward' CHECK (snake_direction IN ('forward', 'reverse')),
  draft_date TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Create draft_picks table
CREATE TABLE IF NOT EXISTS draft_picks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  draft_id UUID NOT NULL REFERENCES drafts(id) ON DELETE CASCADE,
  team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  round_number INTEGER NOT NULL CHECK (round_number BETWEEN 1 AND 6),
  pick_number INTEGER NOT NULL,
  position_bucket INTEGER NOT NULL CHECK (position_bucket BETWEEN 1 AND 6),
  picked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  picked_by UUID REFERENCES auth.users(id)
);

-- Add indexes for performance
CREATE INDEX IF NOT EXISTS idx_drafts_season_id ON drafts(season_id);
CREATE INDEX IF NOT EXISTS idx_drafts_status ON drafts(status);
CREATE INDEX IF NOT EXISTS idx_draft_picks_draft_id ON draft_picks(draft_id);
CREATE INDEX IF NOT EXISTS idx_draft_picks_team_id ON draft_picks(team_id);
CREATE INDEX IF NOT EXISTS idx_draft_picks_player_id ON draft_picks(player_id);

-- Add unique constraint for team_players position if it doesn't exist
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 
        FROM information_schema.table_constraints 
        WHERE table_name = 'team_players' 
        AND constraint_name = 'team_players_team_id_position_unique'
    ) THEN
        ALTER TABLE team_players 
        ADD CONSTRAINT team_players_team_id_position_unique 
        UNIQUE (team_id, position);
    END IF;
END
$$;

-- Enable RLS on draft tables
ALTER TABLE drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE draft_picks ENABLE ROW LEVEL SECURITY;

-- Create RLS policies for drafts
DROP POLICY IF EXISTS "Allow authenticated users to view drafts" ON drafts;
CREATE POLICY "Allow authenticated users to view drafts" ON drafts
  FOR SELECT USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Allow service_role to manage drafts" ON drafts;
CREATE POLICY "Allow service_role to manage drafts" ON drafts
  FOR ALL USING (auth.role() = 'service_role');

-- Create RLS policies for draft_picks
DROP POLICY IF EXISTS "Allow authenticated users to view draft_picks" ON draft_picks;
CREATE POLICY "Allow authenticated users to view draft_picks" ON draft_picks
  FOR SELECT USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Allow service_role to manage draft_picks" ON draft_picks;
CREATE POLICY "Allow service_role to manage draft_picks" ON draft_picks
  FOR ALL USING (auth.role() = 'service_role');
