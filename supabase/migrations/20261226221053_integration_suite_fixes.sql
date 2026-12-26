-- Fixes found by the integration suite (packages/core/integration).
--
-- 1. Draft pool players must have picked_at NULL: the web and mobile boards list
-- only unpicked rows (team_id IS NULL AND picked_at IS NULL). The pool built by
-- draft_build_teams_and_pool (20261204230326) left picked_at to the column
-- default now(), so a newly scheduled draft showed no available players.
-- Found by the integration suite (packages/core/integration).

-- picked_at is set when a pick is made (make_draft_pick) or a player is
-- pre-filled (captains, champions); it never needs a default.
ALTER TABLE public.draft_picks ALTER COLUMN picked_at DROP DEFAULT;

-- Repair any not-yet-started draft scheduled with the bad default.
UPDATE public.draft_picks dp
   SET picked_at = NULL
  FROM public.drafts d
 WHERE d.id = dp.draft_id
   AND d.status IN ('setup', 'scheduled')
   AND dp.team_id IS NULL
   AND dp.picked_at IS NOT NULL;

-- 2. create_team_match had no admin check: any signed-in member could add
--    matches to a season. Its only callers are the admin schedule tools.
CREATE OR REPLACE FUNCTION public.create_team_match(p_home_team_id uuid, p_away_team_id uuid, p_date text, p_course_id uuid, p_course text, p_week_number integer, p_season_id uuid, p_status text)
 RETURNS TABLE(match_id uuid)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_course_name text;
BEGIN
  -- Admin only: creating matches is part of building the schedule.
  IF NOT public.is_app_admin() THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = 'insufficient_privilege';
  END IF;

  -- Get course name from course_id if not provided
  IF p_course IS NULL OR p_course = '' THEN
    SELECT c.name INTO v_course_name FROM courses c WHERE c.id = p_course_id;
    p_course := COALESCE(v_course_name, '');
  END IF;

  RETURN QUERY
  INSERT INTO matches (
    home_team_id,
    away_team_id,
    date,
    course_id,
    course,
    week_number,
    season_id,
    status
  ) VALUES (
    p_home_team_id,
    p_away_team_id,
    COALESCE(p_date::date, CURRENT_DATE),
    p_course_id,
    p_course,
    COALESCE(p_week_number, 1),
    p_season_id,
    COALESCE(p_status, 'scheduled')
  )
  RETURNING matches.id AS match_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.create_team_match(uuid, uuid, text, uuid, text, integer, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_team_match(uuid, uuid, text, uuid, text, integer, uuid, text) TO authenticated;
