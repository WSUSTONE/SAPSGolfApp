-- =============================================================================
-- Scorecard confirmation columns + RPC
--
-- Problem: player_confirmed / opponent_confirmed were only in-memory local state
-- on each device. When Player A confirmed, Player B never saw it because nothing
-- was written to the database.
--
-- Fix:
--   1. Add confirmation columns to player_matches (flag + who confirmed + when)
--   2. Add confirm_scorecard() RPC that persists the confirmation, records the
--      confirming auth user, and auto-completes the match when both sides confirm.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Schema changes
-- ---------------------------------------------------------------------------

ALTER TABLE public.player_matches
  ADD COLUMN IF NOT EXISTS player_confirmed        boolean   NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS opponent_confirmed      boolean   NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS player_confirmed_by     uuid      REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS opponent_confirmed_by   uuid      REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS player_confirmed_at     timestamptz,
  ADD COLUMN IF NOT EXISTS opponent_confirmed_at   timestamptz;

-- ---------------------------------------------------------------------------
-- 2. confirm_scorecard RPC
--
-- Parameters
--   p_player_match_id  — the player_matches row to confirm
--   p_side             — 'player' | 'opponent'  (which side is confirming)
--   p_gross_score, p_net_score, p_opponent_gross_score, p_opponent_net_score,
--   p_points, p_opponent_points  — totals passed by the client (only used when
--                                  both sides are confirmed and match completes)
--   p_player_absent, p_opponent_absent — absence flags
--
-- Behavior
--   • Sets the confirmation flag + confirmed_by (auth.uid()) + confirmed_at for
--     the requested side.
--   • Non-admins can only confirm their own side (player or opponent on the row).
--   • When both sides are confirmed the function calls update_player_match_totals
--     to write final scores and mark the match completed.
--   • Returns { success, player_confirmed, opponent_confirmed, match_completed }
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.confirm_scorecard(
  p_player_match_id       uuid,
  p_side                  text,             -- 'player' | 'opponent'
  p_gross_score           integer           DEFAULT 0,
  p_net_score             integer           DEFAULT 0,
  p_opponent_gross_score  integer           DEFAULT 0,
  p_opponent_net_score    integer           DEFAULT 0,
  p_points                numeric           DEFAULT 0,
  p_opponent_points       numeric           DEFAULT 0,
  p_player_absent         boolean           DEFAULT false,
  p_opponent_absent       boolean           DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_auth_id   uuid := auth.uid();
  v_caller_player_id uuid;
  v_row_player_id    uuid;
  v_row_opponent_id  uuid;
  v_is_admin         boolean := false;
  v_player_confirmed   boolean;
  v_opponent_confirmed boolean;
  v_both_confirmed     boolean;
  v_complete_result    jsonb;
BEGIN
  -- Validate side parameter
  IF p_side NOT IN ('player', 'opponent') THEN
    RETURN jsonb_build_object('success', false, 'error', 'p_side must be ''player'' or ''opponent''');
  END IF;

  -- Resolve calling auth user → player record
  SELECT player_id INTO v_caller_player_id
  FROM public.player_auth_mappings
  WHERE auth_user_id = v_caller_auth_id
  LIMIT 1;

  -- Check admin status
  IF v_caller_player_id IS NOT NULL THEN
    SELECT public.is_admin(v_caller_player_id) INTO v_is_admin;
  END IF;

  -- Fetch the row
  SELECT player_id, opponent_id, player_confirmed, opponent_confirmed
  INTO v_row_player_id, v_row_opponent_id, v_player_confirmed, v_opponent_confirmed
  FROM public.player_matches
  WHERE id = p_player_match_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'player_match not found');
  END IF;

  -- Authorization: non-admins may only confirm their own side
  IF NOT v_is_admin THEN
    IF v_caller_player_id IS NULL THEN
      RETURN jsonb_build_object('success', false, 'error', 'Unauthorized: no linked player');
    END IF;

    IF p_side = 'player' AND v_caller_player_id <> v_row_player_id THEN
      RETURN jsonb_build_object('success', false, 'error', 'Unauthorized: you are not the player on this row');
    END IF;

    IF p_side = 'opponent' AND v_caller_player_id <> v_row_opponent_id THEN
      RETURN jsonb_build_object('success', false, 'error', 'Unauthorized: you are not the opponent on this row');
    END IF;
  END IF;

  -- Set the confirmation flag for the requested side
  IF p_side = 'player' THEN
    UPDATE public.player_matches
    SET player_confirmed      = true,
        player_confirmed_by   = v_caller_auth_id,
        player_confirmed_at   = now(),
        updated_at            = now()
    WHERE id = p_player_match_id;

    v_player_confirmed := true;

  ELSE -- opponent
    UPDATE public.player_matches
    SET opponent_confirmed     = true,
        opponent_confirmed_by  = v_caller_auth_id,
        opponent_confirmed_at  = now(),
        updated_at             = now()
    WHERE id = p_player_match_id;

    v_opponent_confirmed := true;
  END IF;

  v_both_confirmed := v_player_confirmed AND v_opponent_confirmed;

  -- When both sides are confirmed, complete the match
  IF v_both_confirmed THEN
    SELECT public.update_player_match_totals(
      p_player_match_id,
      p_gross_score,
      p_net_score,
      p_opponent_gross_score,
      p_opponent_net_score,
      p_points,
      p_opponent_points,
      p_player_absent,
      p_opponent_absent
    ) INTO v_complete_result;

    IF NOT (v_complete_result->>'success')::boolean THEN
      RETURN jsonb_build_object(
        'success', false,
        'error', 'Confirmation saved but match completion failed: ' || (v_complete_result->>'error'),
        'player_confirmed',   v_player_confirmed,
        'opponent_confirmed', v_opponent_confirmed,
        'match_completed',    false
      );
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'success',            true,
    'player_confirmed',   v_player_confirmed,
    'opponent_confirmed', v_opponent_confirmed,
    'match_completed',    v_both_confirmed
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.confirm_scorecard(uuid, text, integer, integer, integer, integer, numeric, numeric, boolean, boolean) TO authenticated;

-- ---------------------------------------------------------------------------
-- 3. Expose confirmation columns in get_player_match_by_id
--    (re-creates the RPC so clients can read the current confirmation state
--     on page load and show the correct confirmed/not-confirmed UI)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_player_match_by_id(
  p_player_match_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result jsonb;
BEGIN
  SELECT jsonb_build_object(
    'id',                       pm.id,
    'match_id',                 pm.match_id,
    'player_id',                pm.player_id,
    'opponent_id',              pm.opponent_id,
    'tee_time',                 pm.tee_time,
    'tee_id',                   pm.player_tee_id,
    'player_tee_id',            pm.player_tee_id,
    'opponent_tee_id',          pm.opponent_tee_id,
    'tee_name',                 t_player.name,
    'player_tee_name',          t_player.name,
    'opponent_tee_name',        t_opp.name,
    'nine_played',              pm.nine_played,
    'position',                 pm.position,
    'player_handicap',          pm.player_handicap,
    'opponent_handicap',        pm.opponent_handicap,
    'gross_score',              pm.gross_score,
    'net_score',                pm.net_score,
    'opponent_gross_score',     pm.opponent_gross_score,
    'opponent_net_score',       pm.opponent_net_score,
    'points',                   pm.points,
    'opponent_points',          pm.opponent_points,
    'player_absent',            pm.player_absent,
    'opponent_absent',          pm.opponent_absent,
    'status',                   pm.status,
    'scorecard_image_url',      pm.scorecard_image_url,
    -- confirmation state
    'player_confirmed',         pm.player_confirmed,
    'opponent_confirmed',       pm.opponent_confirmed,
    'player_confirmed_by',      pm.player_confirmed_by,
    'opponent_confirmed_by',    pm.opponent_confirmed_by,
    'player_confirmed_at',      pm.player_confirmed_at,
    'opponent_confirmed_at',    pm.opponent_confirmed_at,
    -- joined fields
    'player_name',              p_player.name,
    'opponent_name',            p_opp.name,
    'course_id',                m.course_id,
    'course_name',              c.name,
    'date',                     m.date,
    'week_number',              m.week_number,
    'season_id',                m.season_id,
    'team_name',                t_team.name,
    'opponent_team_name',       t_opp_team.name
  )
  INTO v_result
  FROM public.player_matches pm
  JOIN public.players        p_player   ON p_player.id   = pm.player_id
  JOIN public.players        p_opp      ON p_opp.id      = pm.opponent_id
  JOIN public.matches        m          ON m.id           = pm.match_id
  JOIN public.courses        c          ON c.id           = m.course_id
  LEFT JOIN public.tees      t_player   ON t_player.id   = pm.player_tee_id
  LEFT JOIN public.tees      t_opp      ON t_opp.id      = pm.opponent_tee_id
  LEFT JOIN public.team_players tp      ON tp.player_id  = pm.player_id
  LEFT JOIN public.teams     t_team     ON t_team.id      = tp.team_id
                                       AND t_team.season_id = m.season_id
  LEFT JOIN public.team_players tp_opp  ON tp_opp.player_id = pm.opponent_id
  LEFT JOIN public.teams     t_opp_team ON t_opp_team.id  = tp_opp.team_id
                                       AND t_opp_team.season_id = m.season_id
  WHERE pm.id = p_player_match_id;

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_match_by_id(uuid) TO authenticated;
