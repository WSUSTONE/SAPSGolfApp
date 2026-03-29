-- Allows an authenticated user to permanently delete their own account.
-- Personal data is anonymized on the player record so league history
-- (matches, scores, handicap history) remains intact but is no longer
-- personally identifiable. The Supabase auth user is fully deleted.

CREATE OR REPLACE FUNCTION public.delete_current_user_account()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_player_id uuid;
  v_auth_id   uuid;
BEGIN
  v_auth_id := auth.uid();

  IF v_auth_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- Resolve the player linked to this auth user
  SELECT player_id INTO v_player_id
  FROM public.player_auth_mappings
  WHERE auth_user_id = v_auth_id
  LIMIT 1;

  IF v_player_id IS NOT NULL THEN
    -- Remove device tokens (prevents orphaned push notifications)
    DELETE FROM public.push_tokens WHERE player_id = v_player_id;

    -- Remove notification preferences
    DELETE FROM public.notification_preferences WHERE player_id = v_player_id;

    -- Remove tee preferences
    DELETE FROM public.player_season_tee_preferences WHERE player_id = v_player_id;

    -- Anonymize the player record so historical league data stays consistent
    UPDATE public.players
    SET
      name                   = 'Deleted Player',
      email                  = '',
      phone                  = NULL,
      discord_handle         = NULL,
      date_of_birth          = NULL,
      tee_time_preference    = NULL,
      tee_time_preference_note = NULL,
      is_active              = false,
      updated_at             = now()
    WHERE id = v_player_id;

    -- Remove the auth mapping last (after player data is cleaned)
    DELETE FROM public.player_auth_mappings WHERE auth_user_id = v_auth_id;
  END IF;

  -- Delete the Supabase auth user (requires SECURITY DEFINER / superuser)
  DELETE FROM auth.users WHERE id = v_auth_id;

  RETURN true;
END;
$$;

-- Only authenticated users can call this on their own account
REVOKE ALL ON FUNCTION public.delete_current_user_account() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_current_user_account() TO authenticated;

COMMENT ON FUNCTION public.delete_current_user_account() IS
  'Permanently deletes the calling user''s account. Player record is anonymized to preserve league history. Auth user is fully removed.';
