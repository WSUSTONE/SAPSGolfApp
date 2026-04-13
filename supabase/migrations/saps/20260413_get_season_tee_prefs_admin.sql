-- =============================================================================
-- Admin RPC: get all tee preferences for a season
--
-- The HandicapManagement admin page queries player_season_tee_preferences
-- directly from the client, but RLS only allows players to read their own row.
-- This SECURITY DEFINER function bypasses RLS so admins can see all preferences.
--
-- Returns one row per player in the season (via player_matches), merged with
-- their tee preference if one exists, plus the season's default tees from
-- season_tee_mappings so the UI can show what "Default" actually means.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.get_season_tee_prefs_admin(
  p_season_id uuid
)
RETURNS TABLE (
  player_id             uuid,
  use_age_adjusted_tee  boolean,
  preferred_tee_id      uuid,
  preferred_tee_name    text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    p.id                                                AS player_id,
    COALESCE(pstp.use_age_adjusted_tee, false)          AS use_age_adjusted_tee,
    pstp.preferred_tee_id,
    pstp.preferred_tee_name
  FROM public.players p
  LEFT JOIN public.player_season_tee_preferences pstp
         ON pstp.player_id = p.id
        AND pstp.season_id = p_season_id
  ORDER BY p.name;
$$;

GRANT EXECUTE ON FUNCTION public.get_season_tee_prefs_admin(uuid) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────────
-- Also expose the season's default tee names by position group so the UI can
-- show what "Default" means for group-1 (positions 1-3) and group-2 (4-6).
-- ─────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.get_season_default_tees(
  p_season_id uuid
)
RETURNS TABLE (
  position_group integer,
  tee_id         uuid,
  tee_name       text,
  course_id      uuid,
  course_name    text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    stm.position_group,
    stm.tee_id,
    t.name   AS tee_name,
    c.id     AS course_id,
    c.name   AS course_name
  FROM public.season_tee_mappings stm
  JOIN public.tees    t ON t.id = stm.tee_id
  JOIN public.courses c ON c.id = stm.course_id
  WHERE stm.season_id = p_season_id
  ORDER BY c.name, stm.position_group;
$$;

GRANT EXECUTE ON FUNCTION public.get_season_default_tees(uuid) TO authenticated;
