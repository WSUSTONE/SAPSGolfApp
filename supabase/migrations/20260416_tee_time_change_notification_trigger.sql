-- Trigger to send push notifications when a player's tee time changes.
-- Uses pg_net to call the tee-time-update edge function.
--
-- The anon key is used to authorise the edge function call — it is already
-- public (embedded in the mobile app). The edge function itself uses the
-- SUPABASE_SERVICE_ROLE_KEY env var (set in Supabase dashboard) for any
-- privileged DB operations, so the anon key is sufficient here.

CREATE OR REPLACE FUNCTION public.notify_player_tee_time_change()
RETURNS TRIGGER AS $$
DECLARE
  function_url  CONSTANT TEXT := 'https://sqqpnlotyyootgdjzqkz.supabase.co/functions/v1/tee-time-update';
  anon_key      CONSTANT TEXT := 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNxcXBubG90eXlvb3RnZGp6cWt6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDYyMTY3MzcsImV4cCI6MjA2MTc5MjczN30.4g4gbBqK_s4X5SwAMbhw4XAXsW5_eWFDQ7Gp7dgfshI';
  payload JSONB;
BEGIN
  -- Only fire when tee_time actually changed
  IF OLD.tee_time IS NOT DISTINCT FROM NEW.tee_time THEN
    RETURN NEW;
  END IF;

  -- Skip if no player assigned yet
  IF NEW.player_id IS NULL THEN
    RETURN NEW;
  END IF;

  payload := jsonb_build_object(
    'player_id',   NEW.player_id,
    'match_id',    NEW.match_id,
    'new_tee_time', NEW.tee_time
  );

  PERFORM net.http_post(
    function_url,
    payload,
    '{}'::jsonb,
    jsonb_build_object(
      'content-type', 'application/json',
      'authorization', 'Bearer ' || anon_key
    ),
    5000
  );

  RAISE LOG 'Tee time change notification queued for player % (match %, new time %)',
    NEW.player_id, NEW.match_id, NEW.tee_time;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_player_matches_tee_time_change ON public.player_matches;
CREATE TRIGGER trg_player_matches_tee_time_change
  AFTER UPDATE ON public.player_matches
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_player_tee_time_change();
