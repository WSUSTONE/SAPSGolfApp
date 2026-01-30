-- Update the drafts status check constraint to include 'scheduled'
-- This allows the new scheduled state for drafts

-- Drop the existing constraint
ALTER TABLE drafts DROP CONSTRAINT IF EXISTS drafts_status_check;

-- Add the updated constraint with 'scheduled' included
ALTER TABLE drafts 
ADD CONSTRAINT drafts_status_check 
CHECK (status IN ('setup', 'scheduled', 'in_progress', 'completed', 'cancelled'));

-- Add comment for clarity
COMMENT ON CONSTRAINT drafts_status_check ON drafts IS 'Ensures draft status is one of: setup, scheduled, in_progress, completed, cancelled';
