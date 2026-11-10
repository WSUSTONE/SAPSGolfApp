-- Admin RPCs for managing playing groups (Best 3 of 4 Best Ball)
-- All functions are SECURITY DEFINER — writes bypass RLS
-- Caller must be an admin for mutating operations

-- ─── Helper: resolve caller's player_id ───────────────────────────────────────

CREATE OR REPLACE FUNCTION public.create_playing_group(
  p_tournament_id uuid,
  p_round_id      uuid,
  p_tee_time      time    DEFAULT NULL,
  p_starting_hole integer DEFAULT 1
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_player_id uuid;
  v_is_admin         boolean;
  v_group_id         uuid;
BEGIN
  SELECT pam.player_id INTO v_caller_player_id
    FROM public.player_auth_mappings pam
   WHERE pam.auth_user_id = auth.uid()
   LIMIT 1;

  IF v_caller_player_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'Player profile not found');
  END IF;

  SELECT EXISTS (SELECT 1 FROM public.admins WHERE player_id = v_caller_player_id)
    INTO v_is_admin;

  IF NOT v_is_admin THEN
    RETURN jsonb_build_object('success', false, 'message', 'Admin access required');
  END IF;

  INSERT INTO public.tournament_playing_groups
    (tournament_id, round_id, tee_time, starting_hole)
  VALUES
    (p_tournament_id, p_round_id, p_tee_time, p_starting_hole)
  RETURNING id INTO v_group_id;

  RETURN jsonb_build_object('success', true, 'group_id', v_group_id);
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_playing_group(uuid, uuid, time, integer) TO authenticated;

-- ─────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.assign_player_to_group(
  p_group_id  uuid,
  p_player_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_player_id uuid;
  v_is_admin         boolean;
  v_tournament_id    uuid;
  v_round_id         uuid;
  v_team_id          uuid;
BEGIN
  SELECT pam.player_id INTO v_caller_player_id
    FROM public.player_auth_mappings pam
   WHERE pam.auth_user_id = auth.uid()
   LIMIT 1;

  SELECT EXISTS (SELECT 1 FROM public.admins WHERE player_id = v_caller_player_id)
    INTO v_is_admin;

  IF NOT v_is_admin THEN
    RETURN jsonb_build_object('success', false, 'message', 'Admin access required');
  END IF;

  SELECT g.tournament_id, g.round_id
    INTO v_tournament_id, v_round_id
    FROM public.tournament_playing_groups g
   WHERE g.id = p_group_id;

  IF v_tournament_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'Playing group not found');
  END IF;

  -- Validate player is enrolled in the tournament
  IF NOT EXISTS (
    SELECT 1 FROM public.tournament_players tp
     WHERE tp.tournament_id = v_tournament_id
       AND tp.player_id = p_player_id
       AND tp.is_active = true
  ) THEN
    RETURN jsonb_build_object('success', false, 'message', 'Player is not enrolled in this tournament');
  END IF;

  -- Check player is not already in another group for this round (uses denormalized round_id)
  IF EXISTS (
    SELECT 1
      FROM public.tournament_playing_group_players pgp
     WHERE pgp.player_id = p_player_id
       AND pgp.round_id  = v_round_id
  ) THEN
    RETURN jsonb_build_object('success', false, 'message', 'Player is already assigned to a group in this round');
  END IF;

  -- Get the player's team for denormalization
  SELECT tp.team_id INTO v_team_id
    FROM public.tournament_players tp
   WHERE tp.tournament_id = v_tournament_id
     AND tp.player_id = p_player_id
   LIMIT 1;

  INSERT INTO public.tournament_playing_group_players (group_id, player_id, team_id, round_id)
  VALUES (p_group_id, p_player_id, v_team_id, v_round_id)
  ON CONFLICT (group_id, player_id) DO NOTHING;

  RETURN jsonb_build_object('success', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.assign_player_to_group(uuid, uuid) TO authenticated;

-- ─────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.remove_player_from_group(
  p_group_id  uuid,
  p_player_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_player_id uuid;
  v_is_admin         boolean;
  v_is_submitted     boolean;
BEGIN
  SELECT pam.player_id INTO v_caller_player_id
    FROM public.player_auth_mappings pam
   WHERE pam.auth_user_id = auth.uid()
   LIMIT 1;

  SELECT EXISTS (SELECT 1 FROM public.admins WHERE player_id = v_caller_player_id)
    INTO v_is_admin;

  IF NOT v_is_admin THEN
    RETURN jsonb_build_object('success', false, 'message', 'Admin access required');
  END IF;

  SELECT g.is_submitted INTO v_is_submitted
    FROM public.tournament_playing_groups g
   WHERE g.id = p_group_id;

  IF v_is_submitted THEN
    RETURN jsonb_build_object('success', false, 'message', 'Cannot modify a submitted group');
  END IF;

  DELETE FROM public.tournament_playing_group_players
   WHERE group_id = p_group_id AND player_id = p_player_id;

  RETURN jsonb_build_object('success', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.remove_player_from_group(uuid, uuid) TO authenticated;

-- ─────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.get_playing_groups(
  p_tournament_id uuid,
  p_round_id      uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result jsonb;
BEGIN
  SELECT jsonb_agg(
    jsonb_build_object(
      'group_id',       g.id,
      'tee_time',       g.tee_time,
      'starting_hole',  g.starting_hole,
      'is_submitted',   g.is_submitted,
      'submitted_at',   g.submitted_at,
      'players',        COALESCE((
        SELECT jsonb_agg(
          jsonb_build_object(
            'player_id',   pgp.player_id,
            'player_name', p.name,
            'team_id',     pgp.team_id,
            'team_name',   tt.name,
            'handicap_index', COALESCE(tp.index_override, p.handicap_index)
          )
          ORDER BY p.name
        )
        FROM public.tournament_playing_group_players pgp
        JOIN public.players p ON p.id = pgp.player_id
        LEFT JOIN public.tournament_teams tt ON tt.id = pgp.team_id
        LEFT JOIN public.tournament_players tp
          ON tp.tournament_id = p_tournament_id AND tp.player_id = pgp.player_id
       WHERE pgp.group_id = g.id
      ), '[]'::jsonb)
    )
    ORDER BY g.tee_time NULLS LAST, g.starting_hole
  )
  INTO v_result
  FROM public.tournament_playing_groups g
  WHERE g.tournament_id = p_tournament_id
    AND g.round_id = p_round_id;

  RETURN COALESCE(v_result, '[]'::jsonb);
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_playing_groups(uuid, uuid) TO authenticated;
