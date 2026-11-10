-- replace_team_player RPC
-- Swaps one player on a team for another player not currently on any team in
-- the season. After the swap it reorders positions via reorder_team_positions_by_index,
-- then propagates the full positional change to upcoming matches using a safe
-- bulk DELETE + bulk INSERT pattern that avoids player_matches_match_id_player_id_key
-- collisions when positions cascade through the roster (a single swap can shift
-- multiple positions, so several player_ids may move at once).

CREATE OR REPLACE FUNCTION public.replace_team_player(
  p_team_id       uuid,
  p_season_id     uuid,
  p_old_player_id uuid,
  p_new_player_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_season_id  uuid;
  v_temp_pos   integer;
  v_old_roster jsonb;
  v_match_id   uuid;
  v_changes    jsonb;
BEGIN
  -- Verify team belongs to the provided season
  SELECT season_id INTO v_season_id
  FROM public.teams
  WHERE id = p_team_id;

  IF v_season_id IS NULL THEN
    RAISE EXCEPTION 'Team not found';
  END IF;

  IF v_season_id <> p_season_id THEN
    RAISE EXCEPTION 'Team does not belong to the specified season';
  END IF;

  -- Verify the player being replaced is on this team
  IF NOT EXISTS (
    SELECT 1 FROM public.team_players
    WHERE team_id = p_team_id AND player_id = p_old_player_id
  ) THEN
    RAISE EXCEPTION 'Player to replace is not on this team';
  END IF;

  -- Verify the new player is not already on this team
  IF EXISTS (
    SELECT 1 FROM public.team_players
    WHERE team_id = p_team_id AND player_id = p_new_player_id
  ) THEN
    RAISE EXCEPTION 'New player is already on this team';
  END IF;

  -- Verify the new player is not on any other team in this season
  IF EXISTS (
    SELECT 1
    FROM public.team_players tp
    JOIN public.teams t ON t.id = tp.team_id
    WHERE tp.player_id = p_new_player_id
      AND t.season_id  = p_season_id
      AND tp.team_id  <> p_team_id
  ) THEN
    RAISE EXCEPTION 'New player is already on another team in this season';
  END IF;

  -- Snapshot old roster before any changes
  SELECT COALESCE(
    jsonb_agg(jsonb_build_object('player_id', player_id, 'position', position)),
    '[]'::jsonb
  )
  INTO v_old_roster
  FROM public.team_players
  WHERE team_id = p_team_id;

  -- Swap: remove old player, insert new player at collision-free temp position
  DELETE FROM public.team_players
  WHERE team_id = p_team_id AND player_id = p_old_player_id;

  SELECT COALESCE(MAX(position), 0) + 999 INTO v_temp_pos
  FROM public.team_players
  WHERE team_id = p_team_id;

  INSERT INTO public.team_players (team_id, player_id, position)
  VALUES (p_team_id, p_new_player_id, v_temp_pos);

  -- Reorder all positions cleanly by handicap index
  PERFORM public.reorder_team_positions_by_index(p_team_id, p_season_id);

  -- Propagate to upcoming matches: bulk DELETE + bulk INSERT per match to handle
  -- cascading position shifts safely.
  FOR v_match_id IN
    SELECT id
      FROM public.matches
     WHERE (home_team_id = p_team_id OR away_team_id = p_team_id)
       AND season_id = p_season_id
       AND status IN ('scheduled', 'upcoming')
  LOOP
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'pm_id',           pm.id,
      'old_player_id',   pm.player_id,
      'new_player_id',   ntp.player_id,
      'opponent_id',     pm.opponent_id,
      'position',        pm.position,
      'nine_played',     pm.nine_played,
      'player_tee_id',   pm.player_tee_id,
      'opponent_tee_id', pm.opponent_tee_id,
      'tee_time',        pm.tee_time,
      'created_at',      pm.created_at
    )), '[]'::jsonb)
    INTO v_changes
    FROM public.player_matches pm
    JOIN (
      SELECT (elem->>'player_id')::uuid  AS player_id,
             (elem->>'position')::integer AS position
        FROM jsonb_array_elements(v_old_roster) AS elem
    ) otp ON otp.player_id = pm.player_id
    JOIN public.team_players ntp
         ON ntp.team_id = p_team_id AND ntp.position = otp.position
    WHERE pm.match_id = v_match_id
      AND otp.player_id <> ntp.player_id;

    CONTINUE WHEN v_changes = '[]'::jsonb;

    -- Bulk DELETE: both the rows we identified (player_id = old player) AND any
    -- stale rows where player_id matches an incoming new_player (e.g. left over
    -- from a prior team config). Required to keep the bulk INSERT below from
    -- colliding on (match_id, player_id).
    DELETE FROM public.player_matches pm
    WHERE pm.match_id = v_match_id
      AND (
        pm.id IN (
          SELECT (elem->>'pm_id')::uuid
            FROM jsonb_array_elements(v_changes) AS elem
        )
        OR pm.player_id IN (
          SELECT (elem->>'new_player_id')::uuid
            FROM jsonb_array_elements(v_changes) AS elem
        )
      );

    INSERT INTO public.player_matches (
      match_id, player_id, opponent_id, position, nine_played,
      player_tee_id, opponent_tee_id, tee_time, created_at, updated_at
    )
    SELECT
      v_match_id,
      (elem->>'new_player_id')::uuid,
      NULLIF(elem->>'opponent_id','')::uuid,
      (elem->>'position')::integer,
      elem->>'nine_played',
      NULLIF(elem->>'player_tee_id','')::uuid,
      NULLIF(elem->>'opponent_tee_id','')::uuid,
      elem->>'tee_time',
      (elem->>'created_at')::timestamptz,
      now()
    FROM jsonb_array_elements(v_changes) AS elem;

    UPDATE public.player_matches pm
       SET opponent_id = (elem->>'new_player_id')::uuid,
           updated_at  = now()
      FROM jsonb_array_elements(v_changes) AS elem
     WHERE pm.match_id    = v_match_id
       AND pm.opponent_id = (elem->>'old_player_id')::uuid;
  END LOOP;

  RETURN jsonb_build_object(
    'success',       true,
    'team_id',       p_team_id,
    'old_player_id', p_old_player_id,
    'new_player_id', p_new_player_id
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.replace_team_player(uuid, uuid, uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.replace_team_player(uuid, uuid, uuid, uuid) TO service_role;
