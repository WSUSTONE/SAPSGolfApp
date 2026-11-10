-- Add p_profile_photo_url to update_own_profile so a player can save the
-- public URL of the photo they just uploaded to the profile-photos bucket
-- (see 20260701_add_player_profile_photo.sql / 20260701_profile_photos_storage_rls.sql).
-- Same COALESCE-only-if-provided pattern as every other optional field here,
-- so it can't be cleared through this RPC -- consistent with how phone,
-- discord_handle, etc. already behave.

DROP FUNCTION IF EXISTS public.update_own_profile(text, text, date, integer, text, text, text, text);

CREATE OR REPLACE FUNCTION public.update_own_profile(
  p_name                     text     DEFAULT NULL,
  p_phone                    text     DEFAULT NULL,
  p_date_of_birth            date     DEFAULT NULL,
  p_year_joined              integer  DEFAULT NULL,
  p_discord_handle           text     DEFAULT NULL,
  p_email                    text     DEFAULT NULL,
  p_tee_time_preference      text     DEFAULT NULL,
  p_tee_time_preference_note text     DEFAULT NULL,
  p_profile_photo_url        text     DEFAULT NULL
)
RETURNS SETOF public.players
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_player_id uuid;
BEGIN
  SELECT pam.player_id INTO v_player_id
    FROM public.player_auth_mappings pam
   WHERE pam.auth_user_id = auth.uid()
   LIMIT 1;

  IF v_player_id IS NULL THEN
    RAISE EXCEPTION 'No player profile linked to this account';
  END IF;

  IF p_tee_time_preference IS NOT NULL AND
     p_tee_time_preference NOT IN ('dont_care', 'before_4pm', 'after_4pm', 'other') THEN
    RAISE EXCEPTION 'Invalid tee_time_preference value: %', p_tee_time_preference;
  END IF;

  UPDATE public.players
     SET name                     = COALESCE(p_name, name),
         phone                    = COALESCE(p_phone, phone),
         date_of_birth            = COALESCE(p_date_of_birth, date_of_birth),
         year_joined              = COALESCE(p_year_joined, year_joined),
         discord_handle           = COALESCE(p_discord_handle, discord_handle),
         email                    = COALESCE(p_email, email),
         tee_time_preference      = COALESCE(p_tee_time_preference, tee_time_preference),
         tee_time_preference_note = COALESCE(p_tee_time_preference_note, tee_time_preference_note),
         profile_photo_url        = COALESCE(p_profile_photo_url, profile_photo_url),
         updated_at               = now()
   WHERE id = v_player_id;

  RETURN QUERY SELECT * FROM public.players WHERE id = v_player_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_own_profile(text, text, date, integer, text, text, text, text, text) TO authenticated;
