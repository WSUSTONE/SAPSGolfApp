-- Add tee_time column to tournament_session_matches
-- This allows admins to specify when each match group tees off

ALTER TABLE tournament_session_matches
ADD COLUMN IF NOT EXISTS tee_time TIME;

-- Add a comment for documentation
COMMENT ON COLUMN tournament_session_matches.tee_time IS 'The scheduled tee time for this match (e.g., 08:30)';
