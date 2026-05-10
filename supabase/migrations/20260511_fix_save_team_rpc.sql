-- Fix save_team: replace broken UPDATE-based match propagation with a safe
-- bulk DELETE + bulk INSERT approach that avoids player_matches_match_id_player_id_key
-- collisions when positions cascade through the roster (e.g. removing a mid-roster
-- player promotes everyone below them by one position, so several player_ids shift).
--
-- Logic:
--   1. Upsert the team name.
--   2. Snapshot the old team roster (player_id → position) before any changes.
--   3. Delete all team_players rows and re-insert from p_players.
--   4. For every upcoming match involving this team:
--        a. Collect the full set of (pm_id, old_player, new_player, ...) tuples
--           where our team's player at a given position changed.
--        b. Bulk DELETE all stale player_matches rows for our team in this match.
--        c. Bulk INSERT new rows with the new player_ids — safe because every
--           old occurrence of every new_player_id was already deleted in step b.
--        d. Bulk UPDATE opponent_id in the opposing team's rows.
--   5. Return the updated team as jsonb.

CREATE OR REPLACE FUNCTION public.save_team(
  p_team_id   uuid,
  p_season_id uuid,
  p_name      text,
  p_players   jsonb         -- [{player_id: uuid, position: int}, ...]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_team_id    uuid;
  v_old_roster jsonb;  -- snapshot of team_players before changes
  v_match_id   uuid;
  v_changes    jsonb;  -- all pm rows in a given match that need rewriting
BEGIN
  -- ── 1. Upsert team row ────────────────────────────────────────────────────
  IF p_team_id IS NULL THEN
    INSERT INTO public.teams (season_id, name)
    VALUES (p_season_id, p_name)
    RETURNING id INTO v_team_id;
  ELSE
    v_team_id := p_team_id;
    UPDATE public.teams
       SET name       = p_name,
           updated_at = now()
     WHERE id = v_team_id
       AND season_id = p_season_id;
  END IF;

  -- ── 2. Snapshot old roster before changes ─────────────────────────────────
  SELECT COALESCE(
    jsonb_agg(jsonb_build_object('player_id', player_id, 'position', position)),
    '[]'::jsonb
  )
  INTO v_old_roster
  FROM public.team_players
  WHERE team_id = v_team_id;

  -- ── 3. Replace team_players ───────────────────────────────────────────────
  DELETE FROM public.team_players WHERE team_id = v_team_id;

  INSERT INTO public.team_players (team_id, player_id, position)
  SELECT v_team_id,
         (elem->>'player_id')::uuid,
         (elem->>'position')::integer
    FROM jsonb_array_elements(p_players) AS elem;

  -- ── 4. Propagate roster changes to upcoming matches ───────────────────────
  FOR v_match_id IN
    SELECT id
      FROM public.matches
     WHERE (home_team_id = v_team_id OR away_team_id = v_team_id)
       AND season_id = p_season_id
       AND status IN ('scheduled', 'upcoming')
  LOOP
    -- 4a. Collect all stale rows in this match for our team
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
         ON ntp.team_id = v_team_id AND ntp.position = otp.position
    WHERE pm.match_id = v_match_id
      AND otp.player_id <> ntp.player_id;

    CONTINUE WHEN v_changes = '[]'::jsonb;

    -- 4b. Bulk DELETE all stale rows for this match.
    --     Two categories of rows must go:
    --       (i)  pm rows we identified by pm_id (player_id = our old player),
    --       (ii) any pm row whose player_id equals one of the *new* players —
    --            these are stale rows left behind from a prior team configuration
    --            (e.g. the new player was on this match's opposing team months ago,
    --            then removed without cleaning up player_matches). Without this
    --            sweep, the bulk INSERT below would collide on (match_id, player_id).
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

    -- 4c. Bulk INSERT new rows with new player_ids
    -- Status omitted — set_player_match_status_trigger fills it from the parent match.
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

    -- 4d. Bulk UPDATE opponent_id in opposing team's rows
    UPDATE public.player_matches pm
       SET opponent_id = (elem->>'new_player_id')::uuid,
           updated_at  = now()
      FROM jsonb_array_elements(v_changes) AS elem
     WHERE pm.match_id    = v_match_id
       AND pm.opponent_id = (elem->>'old_player_id')::uuid;
  END LOOP;

  -- ── 5. Return updated team ─────────────────────────────────────────────────
  RETURN (
    SELECT to_jsonb(t)
      FROM public.teams t
     WHERE t.id = v_team_id
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.save_team(uuid, uuid, text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_team(uuid, uuid, text, jsonb) TO service_role;
