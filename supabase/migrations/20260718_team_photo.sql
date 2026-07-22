-- Add photo_url to tournament_teams and an RPC to update it.
-- Photos are stored in the "team-photos" storage bucket at path {teamId}.jpg
-- (admin must create the bucket via dashboard with public read access).

ALTER TABLE public.tournament_teams
  ADD COLUMN IF NOT EXISTS photo_url text;

COMMENT ON COLUMN public.tournament_teams.photo_url IS
  'Public URL to the team photo stored in the team-photos storage bucket.';


-- hr_set_team_photo — admin sets/clears a team photo URL
CREATE OR REPLACE FUNCTION public.hr_set_team_photo(
  p_team_id  uuid,
  p_photo_url text     -- pass NULL to clear
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM _hr_require_admin();

  UPDATE public.tournament_teams
     SET photo_url  = p_photo_url,
         updated_at = now()
   WHERE id = p_team_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Team % not found', p_team_id;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.hr_set_team_photo(uuid, text) TO authenticated;
