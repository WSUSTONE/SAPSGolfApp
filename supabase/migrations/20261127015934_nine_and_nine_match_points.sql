-- 2027 "9 and 9" Game 1 points, enforced where matches are completed.
-- Clients keep sending classic points (hole points + 3 for low net, 1.5 each
-- on a tie). In nine_and_nine seasons the database takes the bonus back off,
-- and an absent opponent is worth scoring.noShowMatchPoints (5) instead of 8.
-- Classic seasons are unchanged. Doing it here covers every client version.

CREATE OR REPLACE FUNCTION public.match_is_nine_and_nine(p_match_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((
    SELECT s.scoring_version = 'nine_and_nine'
      FROM public.matches m
      JOIN public.seasons s ON s.id = m.season_id
     WHERE m.id = p_match_id), false);
$$;

-- Points for the present player when the other side is absent.
CREATE OR REPLACE FUNCTION public.match_absent_points(p_match_id uuid)
RETURNS numeric
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE WHEN public.match_is_nine_and_nine(p_match_id)
              THEN public.league_setting_numeric(ARRAY['scoring','noShowMatchPoints'], 5)
              ELSE 8 END;
$$;

-- Classic points minus the low-net bonus, using the same rule the clients use
-- to add it (calculateTotalPoints): only when both nets are entered.
CREATE OR REPLACE FUNCTION public.nine_and_nine_hole_points(p_points numeric, p_own_net integer, p_other_net integer)
RETURNS numeric
LANGUAGE sql IMMUTABLE
SET search_path = public
AS $$
  SELECT GREATEST(0, COALESCE(p_points, 0) - CASE
    WHEN COALESCE(p_own_net, 0) = 0 OR COALESCE(p_other_net, 0) = 0 THEN 0
    WHEN p_own_net = p_other_net THEN 1.5
    WHEN p_own_net < p_other_net THEN 3
    ELSE 0 END);
$$;

GRANT EXECUTE ON FUNCTION public.match_is_nine_and_nine(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.match_absent_points(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.nine_and_nine_hole_points(numeric, integer, integer) TO authenticated;

CREATE OR REPLACE FUNCTION "public"."update_player_match_totals"("p_player_match_id" "uuid", "p_gross_score" integer, "p_net_score" integer, "p_opponent_gross_score" integer, "p_opponent_net_score" integer, "p_points" numeric, "p_opponent_points" numeric, "p_player_absent" boolean DEFAULT false, "p_opponent_absent" boolean DEFAULT false) RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_caller_player_id uuid;
  v_row_player_id    uuid;
  v_row_opponent_id  uuid;
  v_match_id         uuid;
  v_is_admin         boolean := false;
  v_existing_player_absent   boolean;
  v_existing_opponent_absent boolean;
  v_effective_player_absent   boolean;
  v_effective_opponent_absent boolean;
  v_final_player_points   numeric;
  v_final_opponent_points numeric;
  v_final_player_gross    integer;
  v_final_player_net      integer;
  v_final_opponent_gross  integer;
  v_final_opponent_net    integer;
  v_nine_and_nine         boolean;
  v_absent_points         numeric;
BEGIN
  SELECT player_id INTO v_caller_player_id
  FROM public.player_auth_mappings
  WHERE auth_user_id = auth.uid()
  LIMIT 1;

  IF v_caller_player_id IS NOT NULL THEN
    SELECT public.is_admin(v_caller_player_id) INTO v_is_admin;
  END IF;

  -- Fetch existing absent flags so we honor them even if the caller forgot
  -- to pass them (e.g. confirm flow built with stale playerMatch data).
  SELECT player_id, opponent_id, match_id, player_absent, opponent_absent
  INTO v_row_player_id, v_row_opponent_id, v_match_id,
       v_existing_player_absent, v_existing_opponent_absent
  FROM public.player_matches
  WHERE id = p_player_match_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'player_match not found');
  END IF;

  v_nine_and_nine := public.match_is_nine_and_nine(v_match_id);
  v_absent_points := public.match_absent_points(v_match_id);

  IF NOT v_is_admin THEN
    IF v_caller_player_id IS NULL
       OR (v_caller_player_id <> v_row_player_id
           AND v_caller_player_id <> v_row_opponent_id) THEN
      RETURN jsonb_build_object('success', false, 'error', 'Unauthorized');
    END IF;
    p_opponent_absent := false;
  END IF;

  -- Effective absent state is OR of caller-supplied and DB-existing.
  -- This guarantees absent points stay locked even when the confirm flow
  -- passes stale (false, false) absent flags.
  v_effective_player_absent   := COALESCE(p_player_absent, false)
                                 OR COALESCE(v_existing_player_absent, false);
  v_effective_opponent_absent := COALESCE(p_opponent_absent, false)
                                 OR COALESCE(v_existing_opponent_absent, false);

  -- Compute final points + scores, enforcing the absent rule.
  IF v_effective_player_absent AND v_effective_opponent_absent THEN
    v_final_player_points   := 0;
    v_final_opponent_points := 0;
    v_final_player_gross    := 0;
    v_final_player_net      := 0;
    v_final_opponent_gross  := 0;
    v_final_opponent_net    := 0;
  ELSIF v_effective_player_absent THEN
    v_final_player_points   := 0;
    v_final_opponent_points := v_absent_points;
    v_final_player_gross    := 0;
    v_final_player_net      := 0;
    v_final_opponent_gross  := p_opponent_gross_score;
    v_final_opponent_net    := p_opponent_net_score;
  ELSIF v_effective_opponent_absent THEN
    v_final_player_points   := v_absent_points;
    v_final_opponent_points := 0;
    v_final_player_gross    := p_gross_score;
    v_final_player_net      := p_net_score;
    v_final_opponent_gross  := 0;
    v_final_opponent_net    := 0;
  ELSE
    -- Clients send classic points (hole points + low-net bonus); 9 and 9
    -- Game 1 is hole points only, so the bonus comes off here.
    IF v_nine_and_nine THEN
      v_final_player_points   := public.nine_and_nine_hole_points(p_points, p_net_score, p_opponent_net_score);
      v_final_opponent_points := public.nine_and_nine_hole_points(p_opponent_points, p_opponent_net_score, p_net_score);
    ELSE
      v_final_player_points   := p_points;
      v_final_opponent_points := p_opponent_points;
    END IF;
    v_final_player_gross    := p_gross_score;
    v_final_player_net      := p_net_score;
    v_final_opponent_gross  := p_opponent_gross_score;
    v_final_opponent_net    := p_opponent_net_score;
  END IF;

  UPDATE public.player_matches
  SET
    gross_score           = v_final_player_gross,
    net_score             = v_final_player_net,
    opponent_gross_score  = v_final_opponent_gross,
    opponent_net_score    = v_final_opponent_net,
    points                = v_final_player_points,
    opponent_points       = v_final_opponent_points,
    player_absent         = v_effective_player_absent,
    opponent_absent       = v_effective_opponent_absent,
    status                = 'completed',
    updated_at            = now()
  WHERE id = p_player_match_id;

  PERFORM public.update_adjusted_gross_scores(p_player_match_id);

  UPDATE public.matches
  SET status = 'completed', updated_at = now()
  WHERE id = v_match_id
    AND NOT EXISTS (
      SELECT 1 FROM public.player_matches
      WHERE match_id = v_match_id
        AND (status IS NULL OR status <> 'completed')
    );

  RETURN jsonb_build_object('success', true);
END;
$$;

CREATE OR REPLACE FUNCTION "public"."mark_player_absent"("p_player_match_id" "uuid", "p_is_opponent" boolean DEFAULT false) RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_caller_player_id uuid;
  v_row_player_id    uuid;
  v_row_opponent_id  uuid;
  v_match_id         uuid;
  v_is_admin         boolean := false;
  v_absent_points    numeric;
BEGIN
  SELECT player_id INTO v_caller_player_id
  FROM public.player_auth_mappings
  WHERE auth_user_id = auth.uid()
  LIMIT 1;

  IF v_caller_player_id IS NOT NULL THEN
    SELECT public.is_admin(v_caller_player_id) INTO v_is_admin;
  END IF;

  SELECT player_id, opponent_id, match_id
  INTO v_row_player_id, v_row_opponent_id, v_match_id
  FROM public.player_matches
  WHERE id = p_player_match_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'player_match not found');
  END IF;

  v_absent_points := public.match_absent_points(v_match_id);

  -- Non-admins may only mark themselves (the player side) absent
  IF NOT v_is_admin THEN
    IF p_is_opponent THEN
      RETURN jsonb_build_object('success', false, 'error', 'Unauthorized: only admins can mark the opponent as absent');
    END IF;
    IF v_caller_player_id IS NULL OR v_caller_player_id <> v_row_player_id THEN
      RETURN jsonb_build_object('success', false, 'error', 'Unauthorized: only the player themselves or an admin can mark a player as absent');
    END IF;
  END IF;

  IF p_is_opponent THEN
    -- Opponent is absent: player gets the absent-opponent points, match stays open for score entry
    UPDATE public.player_matches
    SET
      opponent_absent = true,
      player_absent   = false,
      points          = v_absent_points,
      opponent_points = 0,
      updated_at      = now()
    WHERE id = p_player_match_id;
  ELSE
    -- Player is absent: opponent gets the absent-opponent points, match stays open for score entry
    UPDATE public.player_matches
    SET
      player_absent   = true,
      opponent_absent = false,
      points          = 0,
      opponent_points = v_absent_points,
      updated_at      = now()
    WHERE id = p_player_match_id;
  END IF;

  -- Only complete the parent match if both player_matches are now completed.
  -- Since we no longer mark absent matches as completed here, the parent
  -- match will stay in_progress until the present player enters scores.
  UPDATE public.matches
  SET status = 'completed', updated_at = now()
  WHERE id = v_match_id
    AND NOT EXISTS (
      SELECT 1 FROM public.player_matches
      WHERE match_id = v_match_id
        AND (status IS NULL OR status <> 'completed')
    );

  RETURN jsonb_build_object('success', true);
END;
$$;
