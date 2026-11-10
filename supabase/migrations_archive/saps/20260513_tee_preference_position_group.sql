-- =============================================================================
-- Tee Preference: Store preferred_position_group instead of preferred_tee_id
--
-- Root cause fix: preferred_tee_id is a course-specific UUID. When a player's
-- match is at a different course, the tee lookup fails silently and falls back
-- to the default position tee — ignoring the player's Light Blue/Grey choice.
--
-- New model: store preferred_position_group (2 = forward/Light Blue, 3 = Grey).
-- get_player_tee_for_match resolves the correct tee at any course by looking up
-- season_tee_mappings for the current course + preferred group.
-- =============================================================================

-- 1. Add preferred_position_group column to player_season_tee_preferences
ALTER TABLE public.player_season_tee_preferences
  ADD COLUMN IF NOT EXISTS preferred_position_group integer
    CHECK (preferred_position_group IN (2, 3));

COMMENT ON COLUMN public.player_season_tee_preferences.preferred_position_group IS
  '2 = forward/Light Blue (age 60+), 3 = senior/Grey (age 70+). Course-agnostic preference.';

-- 2. Back-fill from existing preferred_tee_id rows where a season mapping exists
UPDATE public.player_season_tee_preferences pstp
SET preferred_position_group = stm.position_group
FROM public.season_tee_mappings stm
WHERE stm.tee_id    = pstp.preferred_tee_id
  AND stm.season_id = pstp.season_id
  AND pstp.preferred_tee_id IS NOT NULL
  AND pstp.preferred_position_group IS NULL;

-- 3. Rewrite get_player_tee_eligibility_info
--    Adds current_preference_position_group to the return set.
--    Also adds position_group to each override object in the jsonb array.
CREATE OR REPLACE FUNCTION public.get_player_tee_eligibility_info(
  p_player_id uuid,
  p_season_id uuid
)
RETURNS TABLE (
  current_age                     integer,
  eligible_age_overrides          jsonb,
  current_preference              text,
  current_preference_tee_id       uuid,
  current_preference_position_group integer,
  uses_age_adjusted               boolean,
  preference_locked               boolean
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_age         integer;
  v_pref_group  integer;
  v_pref_name   text;
  v_pref_tee_id uuid;
  v_use_adj     boolean;
  v_locked      boolean;
BEGIN
  SELECT EXTRACT(YEAR FROM age(current_date, p.date_of_birth))::int
    INTO v_age
  FROM public.players p
  WHERE p.id = p_player_id;

  SELECT
    pstp.preferred_position_group,
    pstp.preferred_tee_name,
    pstp.preferred_tee_id,
    COALESCE(pstp.use_age_adjusted_tee, false),
    COALESCE(pstp.is_locked, false)
  INTO v_pref_group, v_pref_name, v_pref_tee_id, v_use_adj, v_locked
  FROM public.player_season_tee_preferences pstp
  WHERE pstp.player_id = p_player_id
    AND pstp.season_id = p_season_id
  LIMIT 1;

  -- Derive a display name from the group when no name is stored
  IF v_pref_name IS NULL AND v_pref_group IS NOT NULL THEN
    SELECT t.name INTO v_pref_name
    FROM public.season_tee_mappings stm
    JOIN public.tees t ON t.id = stm.tee_id
    WHERE stm.season_id = p_season_id
      AND stm.position_group = v_pref_group
    LIMIT 1;
  END IF;

  RETURN QUERY
  SELECT
    v_age AS current_age,
    COALESCE(
      (
        SELECT jsonb_agg(item.override_obj ORDER BY item.priority_rank, item.course_name)
        FROM (
          -- Group 2: forward / Light Blue (selectable at age 60+)
          SELECT
            c.name AS course_name,
            1 AS priority_rank,
            jsonb_build_object(
              'course_id',    c.id,
              'course_name',  c.name,
              'tee_id',       t.id,
              'tee_name',     t.name,
              'position_group', 2,
              'min_age',      60,
              'eligible',     COALESCE(v_age, 0) >= 60,
              'years_until',  CASE
                                WHEN v_age IS NULL THEN NULL
                                WHEN v_age >= 60 THEN 0
                                ELSE 60 - v_age
                              END,
              'tier',         'forward',
              'selectable',   COALESCE(v_age, 0) >= 60
            ) AS override_obj
          FROM public.season_tee_mappings stm
          JOIN public.courses c ON c.id = stm.course_id
          JOIN public.tees t    ON t.id = stm.tee_id
          WHERE stm.season_id    = p_season_id
            AND stm.position_group = 2

          UNION ALL

          -- Group 3: senior / Grey (selectable at age 70+)
          SELECT
            c.name AS course_name,
            2 AS priority_rank,
            jsonb_build_object(
              'course_id',    c.id,
              'course_name',  c.name,
              'tee_id',       t.id,
              'tee_name',     t.name,
              'position_group', 3,
              'min_age',      70,
              'eligible',     COALESCE(v_age, 0) >= 70,
              'years_until',  CASE
                                WHEN v_age IS NULL THEN NULL
                                WHEN v_age >= 70 THEN 0
                                ELSE 70 - v_age
                              END,
              'tier',         'senior',
              'selectable',   COALESCE(v_age, 0) >= 70
            ) AS override_obj
          FROM public.season_tee_mappings stm
          JOIN public.courses c ON c.id = stm.course_id
          JOIN public.tees t    ON t.id = stm.tee_id
          WHERE stm.season_id    = p_season_id
            AND stm.position_group = 3
        ) item
      ),
      '[]'::jsonb
    ) AS eligible_age_overrides,
    v_pref_name  AS current_preference,
    v_pref_tee_id AS current_preference_tee_id,
    v_pref_group AS current_preference_position_group,
    v_use_adj    AS uses_age_adjusted,
    v_locked     AS preference_locked;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_tee_eligibility_info TO authenticated;


-- 4. Rewrite get_player_tee_for_match
--    Resolves the tee at the current course from preferred_position_group.
--    No longer depends on a course-specific preferred_tee_id UUID.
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
  v_preferred_group  integer;
  v_player_age       integer := null;
  v_preferred_tee_id uuid;
BEGIN
  v_position_group := CASE WHEN p_position <= 3 THEN 1 ELSE 2 END;

  SELECT stm.tee_id INTO v_position_tee_id
  FROM public.season_tee_mappings stm
  WHERE stm.season_id      = p_season_id
    AND stm.course_id      = p_course_id
    AND stm.position_group = v_position_group
  LIMIT 1;

  SELECT
    COALESCE(pstp.use_age_adjusted_tee, false),
    pstp.preferred_position_group
  INTO v_use_age_adjusted, v_preferred_group
  FROM public.player_season_tee_preferences pstp
  WHERE pstp.player_id = p_player_id
    AND pstp.season_id = p_season_id
  LIMIT 1;

  -- Not opted in or no group chosen → default position tee
  IF NOT v_use_age_adjusted OR v_preferred_group IS NULL THEN
    RETURN v_position_tee_id;
  END IF;

  SELECT EXTRACT(YEAR FROM age(current_date, p.date_of_birth))::int
    INTO v_player_age
  FROM public.players p
  WHERE p.id = p_player_id;

  -- Under 60 → not eligible regardless of stored preference
  IF COALESCE(v_player_age, 0) < 60 THEN
    RETURN v_position_tee_id;
  END IF;

  -- Age 60-69 may only use group 2
  IF v_player_age < 70 AND v_preferred_group != 2 THEN
    RETURN v_position_tee_id;
  END IF;

  -- Resolve the tee at this course for the preferred group
  SELECT stm.tee_id INTO v_preferred_tee_id
  FROM public.season_tee_mappings stm
  WHERE stm.season_id      = p_season_id
    AND stm.course_id      = p_course_id
    AND stm.position_group = v_preferred_group
  LIMIT 1;

  RETURN COALESCE(v_preferred_tee_id, v_position_tee_id);
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_tee_for_match TO authenticated;


-- 5. Rewrite update_player_tee_preference
--    Drop all existing overloads first to resolve ambiguity, then recreate
--    with a single unified signature that includes p_preferred_position_group.
DROP FUNCTION IF EXISTS public.update_player_tee_preference(uuid, uuid, uuid, boolean);
DROP FUNCTION IF EXISTS public.update_player_tee_preference(uuid, uuid, uuid, boolean, boolean);
DROP FUNCTION IF EXISTS public.update_player_tee_preference(uuid, uuid, uuid, boolean, boolean, integer);

CREATE OR REPLACE FUNCTION public.update_player_tee_preference(
  p_player_id                uuid,
  p_season_id                uuid,
  p_preferred_tee_id         uuid,             -- deprecated: ignored, kept for compat
  p_use_age_adjusted_tee     boolean,
  p_admin_override           boolean DEFAULT false,
  p_preferred_position_group integer DEFAULT NULL  -- 2=Light Blue, 3=Grey
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin        boolean;
  v_is_same_player  boolean;
  v_is_locked       boolean;
  v_current_age     integer;
  v_effective_group integer := null;
  v_effective_name  text    := null;
BEGIN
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

  SELECT COALESCE(pstp.is_locked, false) INTO v_is_locked
  FROM public.player_season_tee_preferences pstp
  WHERE pstp.player_id = p_player_id AND pstp.season_id = p_season_id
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
      RAISE EXCEPTION 'Player date of birth is required to use age-adjusted tee';
    END IF;

    IF v_current_age < 60 AND NOT p_admin_override THEN
      RAISE EXCEPTION 'Player must be age 60+ to use age-adjusted tee';
    END IF;

    IF p_preferred_position_group IS NOT NULL THEN
      IF p_preferred_position_group NOT IN (2, 3) THEN
        RAISE EXCEPTION 'preferred_position_group must be 2 (forward/Light Blue) or 3 (senior/Grey)';
      END IF;

      IF v_current_age < 70 AND p_preferred_position_group = 3 AND NOT p_admin_override THEN
        RAISE EXCEPTION 'Grey tees (group 3) require age 70+';
      END IF;

      IF NOT EXISTS (
        SELECT 1 FROM public.season_tee_mappings
        WHERE season_id = p_season_id AND position_group = p_preferred_position_group
      ) AND NOT p_admin_override THEN
        RAISE EXCEPTION 'Selected tee group is not configured for this season';
      END IF;

      v_effective_group := p_preferred_position_group;

      -- Representative tee name for display (first course alphabetically)
      SELECT t.name INTO v_effective_name
      FROM public.season_tee_mappings stm
      JOIN public.courses c ON c.id = stm.course_id
      JOIN public.tees t    ON t.id = stm.tee_id
      WHERE stm.season_id      = p_season_id
        AND stm.position_group = v_effective_group
      ORDER BY c.name
      LIMIT 1;
    END IF;
  END IF;

  INSERT INTO public.player_season_tee_preferences (
    player_id,
    season_id,
    preferred_tee_id,
    preferred_tee_name,
    preferred_position_group,
    use_age_adjusted_tee,
    updated_at
  ) VALUES (
    p_player_id,
    p_season_id,
    NULL,
    v_effective_name,
    v_effective_group,
    p_use_age_adjusted_tee,
    now()
  )
  ON CONFLICT (player_id, season_id) DO UPDATE SET
    preferred_tee_id         = NULL,
    preferred_tee_name       = EXCLUDED.preferred_tee_name,
    preferred_position_group = EXCLUDED.preferred_position_group,
    use_age_adjusted_tee     = EXCLUDED.use_age_adjusted_tee,
    updated_at               = now();

  PERFORM public.apply_player_tee_preference_to_matches(p_player_id, p_season_id);
  RETURN true;
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_player_tee_preference TO authenticated;


-- 6. Fix repopulate_season_match_tees: use opponent's own position, not player's
CREATE OR REPLACE FUNCTION public.repopulate_season_match_tees(
  p_season_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  rec              record;
  v_new_player_tee uuid;
  v_new_opp_tee    uuid;
  v_rows           integer := 0;
  v_matches        integer := 0;
  v_match_ids      uuid[]  := '{}';
  v_opp_position   integer;
BEGIN
  FOR rec IN
    SELECT
      pm.id,
      pm.player_id,
      pm.opponent_id,
      pm.position,
      m.id         AS match_id,
      m.course_id,
      m.season_id
    FROM public.player_matches pm
    JOIN public.matches m ON m.id = pm.match_id
    WHERE m.season_id = p_season_id
      AND m.status NOT IN ('completed')
  LOOP
    v_new_player_tee := public.get_player_tee_for_match(
      rec.player_id, rec.season_id, rec.course_id, rec.position
    );

    v_new_opp_tee := NULL;
    IF rec.opponent_id IS NOT NULL THEN
      SELECT tp.position INTO v_opp_position
      FROM public.team_players tp
      JOIN public.teams t ON t.id = tp.team_id
      WHERE tp.player_id  = rec.opponent_id
        AND t.season_id   = rec.season_id
      LIMIT 1;

      v_new_opp_tee := public.get_player_tee_for_match(
        rec.opponent_id, rec.season_id, rec.course_id,
        COALESCE(v_opp_position, rec.position)
      );
    END IF;

    UPDATE public.player_matches
       SET player_tee_id   = v_new_player_tee,
           opponent_tee_id = v_new_opp_tee,
           updated_at      = now()
     WHERE id = rec.id;

    v_rows      := v_rows + 1;
    v_match_ids := array_append(v_match_ids, rec.match_id);
  END LOOP;

  FOR rec IN
    SELECT DISTINCT unnest(v_match_ids) AS match_id
  LOOP
    PERFORM public.recalculate_player_match_handicaps(rec.match_id);
    v_matches := v_matches + 1;
  END LOOP;

  RETURN jsonb_build_object(
    'player_match_rows_updated', v_rows,
    'matches_recalculated',      v_matches
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.repopulate_season_match_tees(uuid) TO authenticated;
