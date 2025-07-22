-- First, update all existing player_matches records to use the status from their parent match
UPDATE player_matches pm
SET status = m.status
FROM matches m
WHERE pm.match_id = m.id
AND pm.status IS NULL;

-- Create a trigger function to automatically copy status from matches to player_matches on insert
CREATE OR REPLACE FUNCTION set_player_match_status_from_match()
RETURNS TRIGGER AS $$
BEGIN
    -- Get the status from the match and set it on the player_match
    NEW.status := (SELECT status FROM matches WHERE id = NEW.match_id);
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Add the trigger to the player_matches table
DROP TRIGGER IF EXISTS set_player_match_status_trigger ON player_matches;
CREATE TRIGGER set_player_match_status_trigger
BEFORE INSERT ON player_matches
FOR EACH ROW
EXECUTE FUNCTION set_player_match_status_from_match();

-- Add a trigger to update player_matches status when the parent match status changes
CREATE OR REPLACE FUNCTION update_player_matches_status_on_match_update()
RETURNS TRIGGER AS $$
BEGIN
    -- Only update if the status changed
    IF OLD.status <> NEW.status THEN
        -- Update all player_matches related to this match
        UPDATE player_matches
        SET status = NEW.status
        WHERE match_id = NEW.id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Add the trigger to the matches table
DROP TRIGGER IF EXISTS update_player_matches_status_trigger ON matches;
CREATE TRIGGER update_player_matches_status_trigger
AFTER UPDATE OF status ON matches
FOR EACH ROW
EXECUTE FUNCTION update_player_matches_status_on_match_update();
