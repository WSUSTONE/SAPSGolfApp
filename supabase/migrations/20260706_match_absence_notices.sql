-- Advance absence notices (lightweight, "Option A"):
-- A player can declare ahead of time that they'll miss an upcoming match.
-- This does NOT change scoring — player_absent / opponent_absent are still
-- set at scoring time as before. A notice only:
--   1. informs the opponent (push notification + in-app notification row)
--   2. surfaces in the apps so both sides (and admins) can see it
--
-- Notices are keyed on the player_matches row + the declaring player, so
-- either side of the pairing can declare independently.

CREATE TABLE IF NOT EXISTS public.match_absence_notices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_match_id uuid NOT NULL REFERENCES public.player_matches(id) ON DELETE CASCADE,
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (player_match_id, player_id)
);

CREATE INDEX IF NOT EXISTS idx_match_absence_notices_pm
  ON public.match_absence_notices(player_match_id);

ALTER TABLE public.match_absence_notices ENABLE ROW LEVEL SECURITY;

-- Anyone signed in can read notices (opponents and admins need to see them).
DROP POLICY IF EXISTS "Authenticated users can read absence notices" ON public.match_absence_notices;
CREATE POLICY "Authenticated users can read absence notices"
ON public.match_absence_notices FOR SELECT
TO authenticated
USING (true);

-- All writes go through the SECURITY DEFINER RPCs below (no INSERT/UPDATE/
-- DELETE policies), which validate that the caller is actually a participant
-- in the match.

-- ---------------------------------------------------------------------------
-- declare_match_absence(p_player_match_id, p_note)
-- Declares that the calling player will miss the given match, and notifies
-- the other side of the pairing via the send-push-notification edge function.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.declare_match_absence(
  p_player_match_id uuid,
  p_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  function_url CONSTANT TEXT := 'https://sqqpnlotyyootgdjzqkz.supabase.co/functions/v1/send-push-notification';
  anon_key     CONSTANT TEXT := 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNxcXBubG90eXlvb3RnZGp6cWt6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDYyMTY3MzcsImV4cCI6MjA2MTc5MjczN30.4g4gbBqK_s4X5SwAMbhw4XAXsW5_eWFDQ7Gp7dgfshI';
  v_player_id uuid;
  v_pm RECORD;
  v_other_id uuid;
  v_player_name text;
  v_week integer;
  v_date date;
  v_body text;
BEGIN
  -- Resolve the calling player
  SELECT pam.player_id INTO v_player_id
    FROM public.player_auth_mappings pam
   WHERE pam.auth_user_id = auth.uid();

  IF v_player_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'No linked player for this account');
  END IF;

  -- Load the pairing row + match info
  SELECT pm.id, pm.player_id, pm.opponent_id, m.status, m.week_number, m.date
    INTO v_pm
    FROM public.player_matches pm
    JOIN public.matches m ON m.id = pm.match_id
   WHERE pm.id = p_player_match_id;

  IF v_pm.id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'Match not found');
  END IF;

  IF v_player_id NOT IN (v_pm.player_id, v_pm.opponent_id) THEN
    RETURN jsonb_build_object('success', false, 'message', 'You are not a participant in this match');
  END IF;

  IF v_pm.status = 'completed' THEN
    RETURN jsonb_build_object('success', false, 'message', 'This match is already completed');
  END IF;

  INSERT INTO public.match_absence_notices (player_match_id, player_id, note)
  VALUES (p_player_match_id, v_player_id, p_note)
  ON CONFLICT (player_match_id, player_id)
  DO UPDATE SET note = EXCLUDED.note, created_at = now();

  -- Notify the other side of the pairing
  v_other_id := CASE WHEN v_player_id = v_pm.player_id THEN v_pm.opponent_id ELSE v_pm.player_id END;
  v_week := v_pm.week_number;
  v_date := v_pm.date;

  IF v_other_id IS NOT NULL THEN
    SELECT name INTO v_player_name FROM public.players WHERE id = v_player_id;

    v_body := COALESCE(v_player_name, 'Your opponent')
      || ' says they can''t make your'
      || COALESCE(' Week ' || v_week, '') || ' match'
      || COALESCE(' on ' || to_char(v_date, 'Mon FMDD'), '')
      || '.'
      || COALESCE(' Note: ' || NULLIF(trim(p_note), ''), '');

    PERFORM net.http_post(
      function_url,
      jsonb_build_object(
        'player_ids', jsonb_build_array(v_other_id),
        'title', 'Opponent Absence Notice',
        'body', v_body,
        'notification_type', 'schedule_change',
        'priority', 'high',
        'data', jsonb_build_object('player_match_id', p_player_match_id, 'kind', 'absence_notice')
      ),
      '{}'::jsonb,
      jsonb_build_object(
        'content-type', 'application/json',
        'authorization', 'Bearer ' || anon_key
      ),
      5000
    );
  END IF;

  RETURN jsonb_build_object('success', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.declare_match_absence(uuid, text) TO authenticated;

-- ---------------------------------------------------------------------------
-- cancel_match_absence(p_player_match_id)
-- Removes the calling player's absence notice and lets the opponent know
-- plans changed.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cancel_match_absence(
  p_player_match_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  function_url CONSTANT TEXT := 'https://sqqpnlotyyootgdjzqkz.supabase.co/functions/v1/send-push-notification';
  anon_key     CONSTANT TEXT := 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNxcXBubG90eXlvb3RnZGp6cWt6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDYyMTY3MzcsImV4cCI6MjA2MTc5MjczN30.4g4gbBqK_s4X5SwAMbhw4XAXsW5_eWFDQ7Gp7dgfshI';
  v_player_id uuid;
  v_pm RECORD;
  v_other_id uuid;
  v_player_name text;
  v_deleted integer;
BEGIN
  SELECT pam.player_id INTO v_player_id
    FROM public.player_auth_mappings pam
   WHERE pam.auth_user_id = auth.uid();

  IF v_player_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'No linked player for this account');
  END IF;

  DELETE FROM public.match_absence_notices
   WHERE player_match_id = p_player_match_id
     AND player_id = v_player_id;
  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  IF v_deleted = 0 THEN
    RETURN jsonb_build_object('success', false, 'message', 'No absence notice to cancel');
  END IF;

  SELECT pm.player_id, pm.opponent_id INTO v_pm
    FROM public.player_matches pm
   WHERE pm.id = p_player_match_id;

  v_other_id := CASE WHEN v_player_id = v_pm.player_id THEN v_pm.opponent_id ELSE v_pm.player_id END;

  IF v_other_id IS NOT NULL THEN
    SELECT name INTO v_player_name FROM public.players WHERE id = v_player_id;

    PERFORM net.http_post(
      function_url,
      jsonb_build_object(
        'player_ids', jsonb_build_array(v_other_id),
        'title', 'Absence Notice Withdrawn',
        'body', COALESCE(v_player_name, 'Your opponent') || ' can make your match after all.',
        'notification_type', 'schedule_change',
        'priority', 'normal',
        'data', jsonb_build_object('player_match_id', p_player_match_id, 'kind', 'absence_notice_cancelled')
      ),
      '{}'::jsonb,
      jsonb_build_object(
        'content-type', 'application/json',
        'authorization', 'Bearer ' || anon_key
      ),
      5000
    );
  END IF;

  RETURN jsonb_build_object('success', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.cancel_match_absence(uuid) TO authenticated;
