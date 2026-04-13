-- =============================================================================
-- Fix age-adjusted tee logic: use only what is mapped for the course
--
--   Age 60-69 (opted in): group 2 mapping for this course, or position tee if
--                          group 2 is not configured for this course
--   Age 70+   (opted in): explicit preferred tee → group 3 mapping for this
--                          course, or position tee if group 3 is not configured
--
-- No silent fallbacks between groups. If a tee group is not mapped for a
-- course the player plays from their default position tee.
-- Opt-in is required — players who haven't set use_age_adjusted_tee = true
-- always play from their default position tee regardless of age.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.get_player_tee_for_match(
  p_player_id uuid,
  p_season_id uuid,
  p_course_id uuid,
  p_position  integer
)
RETURNS uuid
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_position_group   integer;
  v_position_tee_id  uuid;
  v_use_age_adjusted boolean := false;
  v_preferred_tee_id uuid;
  v_player_age       integer := null;
  v_resolved_tee_id  uuid;
BEGIN
  -- Position group: 1-3 → group 1, 4-6 → group 2
  IF p_position <= 3 THEN
    v_position_group := 1;
  ELSE
    v_position_group := 2;
  END IF;

  -- Default tee for this position group (always the fallback)
  SELECT stm.tee_id
    INTO v_position_tee_id
  FROM public.season_tee_mappings stm
  WHERE stm.season_id      = p_season_id
    AND stm.course_id      = p_course_id
    AND stm.position_group = v_position_group
  LIMIT 1;

  -- Player's age-adjusted preference flag and explicit tee choice
  SELECT
    COALESCE(pstp.use_age_adjusted_tee, false),
    pstp.preferred_tee_id
    INTO v_use_age_adjusted, v_preferred_tee_id
  FROM public.player_season_tee_preferences pstp
  WHERE pstp.player_id = p_player_id
    AND pstp.season_id = p_season_id
  LIMIT 1;

  -- Not opted in → default position tee
  IF NOT v_use_age_adjusted THEN
    RETURN v_position_tee_id;
  END IF;

  -- Explicit preferred tee wins at any age (admin-set or 70+ self-selected),
  -- provided the tee actually belongs to the course being played.
  IF v_preferred_tee_id IS NOT NULL
     AND EXISTS (
       SELECT 1 FROM public.tees t
       WHERE t.id = v_preferred_tee_id AND t.course_id = p_course_id
     ) THEN
    RETURN v_preferred_tee_id;
  END IF;

  -- Player age (needed for age-band fallbacks below)
  SELECT EXTRACT(YEAR FROM age(current_date, p.date_of_birth))::int
    INTO v_player_age
  FROM public.players p
  WHERE p.id = p_player_id;

  -- ── 70+ players: group-3 (grey/senior) tee ───────────────────────────────
  IF COALESCE(v_player_age, 0) >= 70 THEN
    SELECT stm.tee_id
      INTO v_resolved_tee_id
    FROM public.season_tee_mappings stm
    WHERE stm.season_id      = p_season_id
      AND stm.course_id      = p_course_id
      AND stm.position_group = 3
    LIMIT 1;

    -- Return group-3 if mapped; otherwise fall back to position tee (no guessing)
    RETURN COALESCE(v_resolved_tee_id, v_position_tee_id);
  END IF;

  -- ── 60-69 players: group-2 (light blue / forward) tee ────────────────────
  IF COALESCE(v_player_age, 0) >= 60 THEN
    SELECT stm.tee_id
      INTO v_resolved_tee_id
    FROM public.season_tee_mappings stm
    WHERE stm.season_id      = p_season_id
      AND stm.course_id      = p_course_id
      AND stm.position_group = 2
    LIMIT 1;

    -- Return group-2 if mapped; otherwise fall back to position tee (no guessing)
    RETURN COALESCE(v_resolved_tee_id, v_position_tee_id);
  END IF;

  -- Under 60 but opted in (admin override) — return position tee
  RETURN v_position_tee_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_tee_for_match TO authenticated;
