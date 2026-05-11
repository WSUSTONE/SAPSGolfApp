-- =============================================================================
-- Flexible Age-Adjusted Tee Selection
--
--   Age 60+: Can CHOOSE to play from Light Blue tees (group 2)
--   Age 70+: Can CHOOSE to play from Light Blue (group 2) OR Grey tees (group 3)
--
-- This replaces automatic assignment with explicit player choice.
-- Players must select their preferred tee in their profile settings.
-- =============================================================================

-- 1. Update get_player_tee_for_match to respect explicit choices
--    - Use preferred_tee_id if set (for any age 60+)
--    - Only auto-assign if no explicit preference and no preferred_tee_id set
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

  -- Player age (needed for eligibility checks)
  SELECT EXTRACT(YEAR FROM age(current_date, p.date_of_birth))::int
    INTO v_player_age
  FROM public.players p
  WHERE p.id = p_player_id;

  -- ── Explicit preferred tee choice takes priority (if player is age-eligible) ─
  -- Allow explicit selection for:
  --   - Age 60-69: can pick group 2 (Light Blue)
  --   - Age 70+: can pick group 2 (Light Blue) or group 3 (Grey)
  IF v_preferred_tee_id IS NOT NULL
     AND COALESCE(v_player_age, 0) >= 60
     AND EXISTS (
       SELECT 1 FROM public.tees t
       WHERE t.id = v_preferred_tee_id AND t.course_id = p_course_id
     ) THEN
    -- Verify the preferred tee is in an allowed group for this player's age
    IF EXISTS (
      SELECT 1 FROM public.season_tee_mappings stm
      JOIN public.tees t ON t.id = stm.tee_id
      WHERE stm.season_id = p_season_id
        AND stm.course_id = p_course_id
        AND stm.tee_id = v_preferred_tee_id
        AND (
          -- Age 60-69: only group 2 allowed
          (v_player_age < 70 AND stm.position_group = 2)
          OR
          -- Age 70+: group 2 OR group 3 allowed
          (v_player_age >= 70 AND stm.position_group IN (2, 3))
        )
    ) THEN
      RETURN v_preferred_tee_id;
    END IF;
  END IF;

  -- ── No explicit preference set → fallback to position tee ─────────────────
  -- (Player opted in but didn't select a specific forward tee)
  RETURN v_position_tee_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_tee_for_match TO authenticated;


-- 2. Update get_player_tee_eligibility_info to show both options for 70+
--    and clarify that 60+ need to make an explicit selection
CREATE OR REPLACE FUNCTION public.get_player_tee_eligibility_info(
  p_player_id uuid,
  p_season_id uuid
)
RETURNS TABLE (
  current_age integer,
  eligible_age_overrides jsonb,
  current_preference text,
  current_preference_tee_id uuid,
  uses_age_adjusted boolean,
  preference_locked boolean
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_age integer;
  v_pref_tee_id uuid;
  v_pref_tee_name text;
  v_use_age_adjusted boolean;
  v_locked boolean;
BEGIN
  -- Get player age
  SELECT EXTRACT(YEAR FROM age(current_date, p.date_of_birth))::int
    INTO v_age
  FROM public.players p
  WHERE p.id = p_player_id;

  -- Get current preference
  SELECT
    pstp.preferred_tee_id,
    pstp.preferred_tee_name,
    COALESCE(pstp.use_age_adjusted_tee, false),
    COALESCE(pstp.is_locked, false)
    INTO v_pref_tee_id, v_pref_tee_name, v_use_age_adjusted, v_locked
  FROM public.player_season_tee_preferences pstp
  WHERE pstp.player_id = p_player_id
    AND pstp.season_id = p_season_id
  LIMIT 1;

  RETURN QUERY
  SELECT
    v_age AS current_age,
    COALESCE(
      (
        SELECT jsonb_agg(item.override_obj ORDER BY item.priority_rank, item.course_name)
        FROM (
          -- 60+ tier: position-group 2 (forward/Light Blue) - now explicitly selectable!
          SELECT
            c.name AS course_name,
            1 AS priority_rank,
            jsonb_build_object(
              'course_id', c.id,
              'course_name', c.name,
              'tee_id', t.id,
              'tee_name', t.name,
              'min_age', 60,
              'eligible', COALESCE(v_age, 0) >= 60,
              'years_until', CASE
                WHEN v_age IS NULL THEN NULL
                WHEN v_age >= 60 THEN 0
                ELSE 60 - v_age
              END,
              'tier', 'forward',
              'selectable', COALESCE(v_age, 0) >= 60  -- 60+ can explicitly select this
            ) AS override_obj
          FROM public.season_tee_mappings stm
          JOIN public.courses c ON c.id = stm.course_id
          JOIN public.tees t ON t.id = stm.tee_id
          WHERE stm.season_id = p_season_id
            AND stm.position_group = 2

          UNION ALL

          -- 70+ tier: position-group 3 (senior/Grey) - selectable by 70+
          SELECT
            c.name AS course_name,
            2 AS priority_rank,
            jsonb_build_object(
              'course_id', c.id,
              'course_name', c.name,
              'tee_id', t.id,
              'tee_name', t.name,
              'min_age', 70,
              'eligible', COALESCE(v_age, 0) >= 70,
              'years_until', CASE
                WHEN v_age IS NULL THEN NULL
                WHEN v_age >= 70 THEN 0
                ELSE 70 - v_age
              END,
              'tier', 'senior',
              'selectable', COALESCE(v_age, 0) >= 70  -- 70+ can select this
            ) AS override_obj
          FROM public.season_tee_mappings stm
          JOIN public.courses c ON c.id = stm.course_id
          JOIN public.tees t ON t.id = stm.tee_id
          WHERE stm.season_id = p_season_id
            AND stm.position_group = 3
        ) item
      ),
      '[]'::jsonb
    ) AS eligible_age_overrides,
    v_pref_tee_name AS current_preference,
    v_pref_tee_id AS current_preference_tee_id,
    v_use_age_adjusted AS uses_age_adjusted,
    v_locked AS preference_locked;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_tee_eligibility_info TO authenticated;


-- 3. Update update_player_tee_preference to allow 60+ to select tees
--    Previously only 70+ could set preferred_tee_id
CREATE OR REPLACE FUNCTION public.update_player_tee_preference(
  p_player_id uuid,
  p_season_id uuid,
  p_preferred_tee_id uuid,
  p_use_age_adjusted_tee boolean,
  p_admin_override boolean
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_current_age integer;
  v_is_admin boolean;
  v_is_same_player boolean;
  v_effective_tee_id uuid := null;
  v_effective_tee_name text := null;
  v_is_locked boolean;
  v_tee_course_id uuid;
  v_tee_group integer;
BEGIN
  -- Check authorization
  SELECT EXISTS (
    SELECT 1 FROM public.admins a
    JOIN public.player_auth_mappings pam ON pam.player_id = a.player_id
    WHERE pam.auth_user_id = auth.uid()
  ) INTO v_is_admin;

  SELECT EXISTS (
    SELECT 1 FROM public.player_auth_mappings pam
    WHERE pam.player_id = p_player_id AND pam.auth_user_id = auth.uid()
  ) INTO v_is_same_player;

  IF NOT (v_is_admin OR v_is_same_player) THEN
    RAISE EXCEPTION 'Not authorized to update this player tee preference';
  END IF;

  SELECT COALESCE(pstp.is_locked, false)
    INTO v_is_locked
  FROM public.player_season_tee_preferences pstp
  WHERE pstp.player_id = p_player_id
    AND pstp.season_id = p_season_id
  LIMIT 1;

  IF v_is_locked AND NOT p_admin_override THEN
    RAISE EXCEPTION 'Tee preference is locked for this season';
  END IF;

  IF p_use_age_adjusted_tee THEN
    SELECT EXTRACT(YEAR FROM age(current_date, p.date_of_birth))::int
      INTO v_current_age
    FROM public.players p
    WHERE p.id = p_player_id;

    IF v_current_age IS NULL THEN
      RAISE EXCEPTION 'Player date of birth is required to use age-adjusted tee mapping';
    END IF;

    IF v_current_age < 60 AND NOT p_admin_override THEN
      RAISE EXCEPTION 'Player must be age 60+ to use age-adjusted tee mapping';
    END IF;

    -- Validate preferred tee selection based on age
    IF p_preferred_tee_id IS NOT NULL THEN
      -- Get the tee's course and group info
      SELECT t.course_id, stm.position_group
        INTO v_tee_course_id, v_tee_group
      FROM public.tees t
      LEFT JOIN public.season_tee_mappings stm 
        ON stm.tee_id = t.id 
        AND stm.season_id = p_season_id
      WHERE t.id = p_preferred_tee_id
      LIMIT 1;

      IF v_tee_course_id IS NULL THEN
        RAISE EXCEPTION 'Preferred tee not found';
      END IF;

      -- Age-based tee selection rules:
      -- 60-69: Can only select group 2 (forward/Light Blue)
      -- 70+: Can select group 2 (Light Blue) OR group 3 (Grey)
      IF v_current_age < 70 AND NOT p_admin_override THEN
        -- Age 60-69: must be group 2
        IF v_tee_group IS NULL OR v_tee_group != 2 THEN
          RAISE EXCEPTION 'Players age 60-69 can only select Light Blue tees (forward tees). Grey tees are available at age 70+.';
        END IF;
      END IF;

      -- Verify the tee is mapped for this season
      IF NOT EXISTS (
        SELECT 1
        FROM public.season_tee_mappings stm
        WHERE stm.season_id = p_season_id
          AND stm.tee_id = p_preferred_tee_id
      ) AND NOT p_admin_override THEN
        RAISE EXCEPTION 'Selected tee must be configured as a season tee mapping';
      END IF;

      v_effective_tee_id := p_preferred_tee_id;
    END IF;
  END IF;

  IF v_effective_tee_id IS NOT NULL THEN
    SELECT t.name
      INTO v_effective_tee_name
    FROM public.tees t
    WHERE t.id = v_effective_tee_id
    LIMIT 1;
  END IF;

  INSERT INTO public.player_season_tee_preferences (
    player_id,
    season_id,
    preferred_tee_id,
    preferred_tee_name,
    use_age_adjusted_tee,
    updated_at
  ) VALUES (
    p_player_id,
    p_season_id,
    v_effective_tee_id,
    v_effective_tee_name,
    p_use_age_adjusted_tee,
    now()
  )
  ON CONFLICT (player_id, season_id)
  DO UPDATE SET
    preferred_tee_id     = EXCLUDED.preferred_tee_id,
    preferred_tee_name   = EXCLUDED.preferred_tee_name,
    use_age_adjusted_tee = EXCLUDED.use_age_adjusted_tee,
    updated_at           = now();

  -- Propagate to existing matches
  PERFORM public.apply_player_tee_preference_to_matches(p_player_id, p_season_id);

  RETURN true;
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_player_tee_preference TO authenticated;
