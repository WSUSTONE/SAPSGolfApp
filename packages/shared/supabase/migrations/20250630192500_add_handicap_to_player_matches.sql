-- Add player_handicap and opponent_handicap to the player_matches table
-- These columns are required by the corrected get_team_matches_by_status function.
ALTER TABLE public.player_matches
ADD COLUMN player_handicap INT,
ADD COLUMN opponent_handicap INT;

COMMENT ON COLUMN public.player_matches.player_handicap IS 'The handicap used by the player for this specific match.';
COMMENT ON COLUMN public.player_matches.opponent_handicap IS 'The handicap used by the opponent for this specific match.';
