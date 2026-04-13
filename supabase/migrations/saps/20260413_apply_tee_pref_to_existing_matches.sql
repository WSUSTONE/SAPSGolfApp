-- =============================================================================
-- Apply player tee preferences to existing player_matches
--
-- Bug: saving a tee preference via update_player_tee_preference had no effect
-- on already-created player_matches rows because recalculate_player_match_handicaps
-- uses the stored player_tee_id without re-calling get_player_tee_for_match.
--
-- Fix:
--   1. New helper apply_player_tee_preference_to_matches(player, season) that
--      re-resolves the tee for ALL non-completed matches (scheduled, upcoming,
--      AND in_progress) and recalculates HCPs.
--   2. update_player_tee_preference calls it after saving the preference.
--
-- Propagation chain:
--   update_player_tee_preference
--     → apply_player_tee_preference_to_matches          (updates player_tee_id / opponent_tee_id)
--       → recalculate_player_match_handicaps             (re-reads stored tee_id → looks up slope → writes player_handicap)
--         → get_player_matches_by_week (tee sheet RPC)   (joins tees fresh at query time → always shows correct name + HCP)
-- =============================================================================

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Helper: re-apply tee preference to all non-completed player_matches
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.apply_player_tee_preference_to_matches(
  p_player_id uuid,
  p_season_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  rec                record;
  v_new_tee_id       uuid;
  v_rows_updated     integer := 0;
  v_affected_matches uuid[]  := '{}';
BEGIN
  -- Rows where this player is the primary player
  -- Include in_progress so an admin tee change takes effect immediately mid-round.
  FOR rec IN
    SELECT pm.id, pm.match_id, pm.position, m.course_id
    FROM   public.player_matches pm
    JOIN   public.matches m ON m.id = pm.match_id
    WHERE  pm.player_id = p_player_id
      AND  m.season_id  = p_season_id
      AND  m.status NOT IN ('completed')
  LOOP
    v_new_tee_id := public.get_player_tee_for_match(
      p_player_id, p_season_id, rec.course_id, rec.position
    );
    UPDATE public.player_matches
       SET player_tee_id = v_new_tee_id,
           updated_at    = now()
     WHERE id = rec.id;
    v_rows_updated     := v_rows_updated + 1;
    v_affected_matches := array_append(v_affected_matches, rec.match_id);
  END LOOP;

  -- Rows where this player is the opponent
  -- position is the matchup slot (same for both sides), so we can use pm.position
  -- directly to resolve the correct tee for this player.
  FOR rec IN
    SELECT pm.id, pm.match_id, pm.position, m.course_id
    FROM   public.player_matches pm
    JOIN   public.matches m ON m.id = pm.match_id
    WHERE  pm.opponent_id = p_player_id
      AND  m.season_id    = p_season_id
      AND  m.status NOT IN ('completed')
  LOOP
    v_new_tee_id := public.get_player_tee_for_match(
      p_player_id, p_season_id, rec.course_id, rec.position
    );
    UPDATE public.player_matches
       SET opponent_tee_id = v_new_tee_id,
           updated_at      = now()
     WHERE id = rec.id;
    v_rows_updated     := v_rows_updated + 1;
    v_affected_matches := array_append(v_affected_matches, rec.match_id);
  END LOOP;

  -- Recalculate handicaps for every affected match (deduplicated)
  FOR rec IN
    SELECT DISTINCT unnest(v_affected_matches) AS match_id
  LOOP
    PERFORM public.recalculate_player_match_handicaps(rec.match_id);
  END LOOP;

  RETURN jsonb_build_object('rows_updated', v_rows_updated);
END;
$$;

GRANT EXECUTE ON FUNCTION public.apply_player_tee_preference_to_matches(uuid, uuid) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Re-create update_player_tee_preference to call the helper at the end
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.update_player_tee_preference(
  p_player_id           uuid,
  p_season_id           uuid,
  p_preferred_tee_id    uuid,
  p_use_age_adjusted_tee boolean,
  p_admin_override      boolean DEFAULT false
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_can_edit          boolean := false;
  v_is_locked         boolean := false;
  v_current_age       integer := null;
  v_effective_tee_id  uuid    := null;
  v_effective_tee_name text   := null;
  v_tee_course_id     uuid    := null;
BEGIN
  -- Player can edit self; admins can override.
  SELECT EXISTS (
    SELECT 1
    FROM public.player_auth_mappings pam
    WHERE pam.player_id    = p_player_id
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

    -- Only 70+ players can pick an explicit senior tee.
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
        WHERE stm.season_id      = p_season_id
          AND stm.course_id      = v_tee_course_id
          AND stm.position_group = 3
          AND stm.tee_id         = p_preferred_tee_id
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
    preferred_tee_id     = EXCLUDED.preferred_tee_id,
    preferred_tee_name   = EXCLUDED.preferred_tee_name,
    use_age_adjusted_tee = EXCLUDED.use_age_adjusted_tee,
    updated_at           = now();

  -- Propagate new tee assignment to all non-completed matches (including in_progress)
  -- and recalculate handicaps so tee sheet and scorecard reflect the change immediately.
  PERFORM public.apply_player_tee_preference_to_matches(p_player_id, p_season_id);

  RETURN true;
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_player_tee_preference TO authenticated;
