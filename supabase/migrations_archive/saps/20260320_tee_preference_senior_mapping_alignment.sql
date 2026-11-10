-- =============================================================================
-- Align tee preference resolution with season tee mappings (including senior/forward)
-- =============================================================================

-- Ensure season tee mappings support group 3 (senior/forward tees)
ALTER TABLE public.season_tee_mappings
DROP CONSTRAINT IF EXISTS season_tee_mappings_position_group_check;

ALTER TABLE public.season_tee_mappings
ADD CONSTRAINT season_tee_mappings_position_group_check
CHECK (position_group IN (1, 2, 3));

COMMENT ON COLUMN public.season_tee_mappings.position_group IS
'1 = positions 1-3 (harder tees), 2 = positions 4-6 (easier tees), 3 = senior/forward tees for age-adjusted players';

-- Keep one mapping per season/course/position group
DELETE FROM public.season_tee_mappings stm
USING (
  SELECT id
  FROM (
    SELECT
      id,
      row_number() OVER (
        PARTITION BY season_id, course_id, position_group
        ORDER BY updated_at DESC NULLS LAST, created_at DESC NULLS LAST, id DESC
      ) AS rn
    FROM public.season_tee_mappings
  ) ranked
  WHERE ranked.rn > 1
) dupes
WHERE stm.id = dupes.id;

ALTER TABLE public.season_tee_mappings
DROP CONSTRAINT IF EXISTS season_tee_mappings_multi_tee_unique;

ALTER TABLE public.season_tee_mappings
DROP CONSTRAINT IF EXISTS season_tee_mappings_season_id_course_id_position_group_key;

ALTER TABLE public.season_tee_mappings
DROP CONSTRAINT IF EXISTS season_tee_mappings_unique_group;

ALTER TABLE public.season_tee_mappings
ADD CONSTRAINT season_tee_mappings_unique_group
UNIQUE (season_id, course_id, position_group);

-- Admin upsert now supports group 3
CREATE OR REPLACE FUNCTION public.admin_upsert_season_tee_mapping(
  p_season_id uuid,
  p_course_id uuid,
  p_position_group integer,
  p_tee_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mapping_id uuid;
BEGIN
  IF p_position_group NOT IN (1, 2, 3) THEN
    RAISE EXCEPTION 'Position group must be 1 (positions 1-3), 2 (positions 4-6), or 3 (senior/forward)';
  END IF;

  INSERT INTO public.season_tee_mappings (
    season_id, course_id, position_group, tee_id, updated_at
  ) VALUES (
    p_season_id, p_course_id, p_position_group, p_tee_id, now()
  )
  ON CONFLICT (season_id, course_id, position_group)
  DO UPDATE SET
    tee_id = EXCLUDED.tee_id,
    updated_at = now()
  RETURNING id INTO v_mapping_id;

  RETURN v_mapping_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_upsert_season_tee_mapping TO authenticated;

-- Tee preference update RPC used by player and admin UI.
CREATE OR REPLACE FUNCTION public.update_player_tee_preference(
  p_player_id uuid,
  p_season_id uuid,
  p_preferred_tee_id uuid,
  p_use_age_adjusted_tee boolean,
  p_admin_override boolean DEFAULT false
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_can_edit boolean := false;
  v_is_locked boolean := false;
  v_current_age integer := null;
  v_effective_tee_id uuid := null;
  v_effective_tee_name text := null;
  v_tee_course_id uuid := null;
BEGIN
  -- Player can edit self; admins can edit anyone via override.
  SELECT EXISTS (
    SELECT 1
    FROM public.player_auth_mappings pam
    WHERE pam.player_id = p_player_id
      AND pam.auth_user_id = auth.uid()
  ) INTO v_can_edit;

  IF NOT v_can_edit AND NOT p_admin_override THEN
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

    -- Only 70+ players can pick explicit senior tee selections.
    IF p_preferred_tee_id IS NOT NULL THEN
      IF v_current_age < 70 AND NOT p_admin_override THEN
        RAISE EXCEPTION 'Only players age 70+ can select a specific senior tee';
      END IF;

      SELECT t.course_id
        INTO v_tee_course_id
      FROM public.tees t
      WHERE t.id = p_preferred_tee_id
      LIMIT 1;

      IF v_tee_course_id IS NULL THEN
        RAISE EXCEPTION 'Preferred tee not found';
      END IF;

      IF NOT EXISTS (
        SELECT 1
        FROM public.season_tee_mappings stm
        WHERE stm.season_id = p_season_id
          AND stm.course_id = v_tee_course_id
          AND stm.position_group = 3
          AND stm.tee_id = p_preferred_tee_id
      ) AND NOT p_admin_override THEN
        RAISE EXCEPTION 'Preferred tee must be configured as a senior/forward (group 3) season tee mapping';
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
    preferred_tee_id = EXCLUDED.preferred_tee_id,
    preferred_tee_name = EXCLUDED.preferred_tee_name,
    use_age_adjusted_tee = EXCLUDED.use_age_adjusted_tee,
    updated_at = now();

  RETURN true;
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_player_tee_preference TO authenticated;

-- Eligibility payload for tee preference UI.
CREATE OR REPLACE FUNCTION public.get_player_tee_eligibility_info(
  p_player_id uuid,
  p_season_id uuid DEFAULT NULL
)
RETURNS TABLE(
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
  v_age integer := null;
  v_pref_tee_id uuid := null;
  v_pref_tee_name text := null;
  v_use_age_adjusted boolean := false;
  v_locked boolean := false;
BEGIN
  SELECT EXTRACT(YEAR FROM age(current_date, p.date_of_birth))::int
    INTO v_age
  FROM public.players p
  WHERE p.id = p_player_id;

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
          -- 60+ tier: position-group 2 (forward) mapping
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
              'tier', 'forward'
            ) AS override_obj
          FROM public.season_tee_mappings stm
          JOIN public.courses c ON c.id = stm.course_id
          JOIN public.tees t ON t.id = stm.tee_id
          WHERE stm.season_id = p_season_id
            AND stm.position_group = 2

          UNION ALL

          -- 70+ tier: position-group 3 (senior) mapping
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
              'tier', 'senior'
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

-- Resolve actual tee used in a match.
-- Age-adjusted players prefer:
--   1) their course-specific preferred tee_id (if set)
--   2) season group 3 mapping (senior/forward)
--   3) season group 2 mapping (forward fallback)
-- then normal position-based mapping.
CREATE OR REPLACE FUNCTION public.get_player_tee_for_match(
  p_player_id uuid,
  p_season_id uuid,
  p_course_id uuid,
  p_position integer
)
RETURNS uuid
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_position_group integer;
  v_position_tee_id uuid;
  v_senior_tee_id uuid;
  v_forward_tee_id uuid;
  v_use_age_adjusted boolean := false;
  v_preferred_tee_id uuid;
  v_player_age integer := null;
BEGIN
  IF p_position <= 3 THEN
    v_position_group := 1;
  ELSE
    v_position_group := 2;
  END IF;

  SELECT stm.tee_id
    INTO v_position_tee_id
  FROM public.season_tee_mappings stm
  WHERE stm.season_id = p_season_id
    AND stm.course_id = p_course_id
    AND stm.position_group = v_position_group
  LIMIT 1;

  SELECT
    COALESCE(pstp.use_age_adjusted_tee, false),
    pstp.preferred_tee_id
    INTO v_use_age_adjusted, v_preferred_tee_id
  FROM public.player_season_tee_preferences pstp
  WHERE pstp.player_id = p_player_id
    AND pstp.season_id = p_season_id
  LIMIT 1;

  SELECT EXTRACT(YEAR FROM age(current_date, p.date_of_birth))::int
    INTO v_player_age
  FROM public.players p
  WHERE p.id = p_player_id;

  IF v_use_age_adjusted THEN
    -- 70+ players can use explicit senior tee choices.
    IF COALESCE(v_player_age, 0) >= 70
       AND v_preferred_tee_id IS NOT NULL
       AND EXISTS (
         SELECT 1
         FROM public.tees t
         WHERE t.id = v_preferred_tee_id
           AND t.course_id = p_course_id
       ) THEN
      RETURN v_preferred_tee_id;
    END IF;

    -- 70+ players can use season senior/forward mapping.
    IF COALESCE(v_player_age, 0) >= 70 THEN
      SELECT stm.tee_id
        INTO v_senior_tee_id
      FROM public.season_tee_mappings stm
      WHERE stm.season_id = p_season_id
        AND stm.course_id = p_course_id
        AND stm.position_group = 3
      LIMIT 1;

      IF v_senior_tee_id IS NOT NULL THEN
        RETURN v_senior_tee_id;
      END IF;
    END IF;

    -- 60+ players (especially 1-3 positions) move to forward/group-2 mapping.
    SELECT stm.tee_id
      INTO v_forward_tee_id
    FROM public.season_tee_mappings stm
    WHERE stm.season_id = p_season_id
      AND stm.course_id = p_course_id
      AND stm.position_group = 2
    LIMIT 1;

    IF v_forward_tee_id IS NOT NULL THEN
      RETURN v_forward_tee_id;
    END IF;
  END IF;

  RETURN v_position_tee_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_tee_for_match TO authenticated;
