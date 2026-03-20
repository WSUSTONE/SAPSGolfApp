-- Migration: Defending Champion Draft Setup
-- Date: 2026-03-19
--
-- Rule: The winning team from the previous season keeps all 6 players.
--       Their 6 players are pre-assigned to a "Defending Champions" team
--       before the regular draft begins.
--
-- Design:
--   • total teams = p_team_count  (e.g. 12)
--   • snake draft teams = p_team_count - 1  (stored in drafts.team_count)
--     → champion team is at index p_team_count-1 (last in created_at order)
--     → make_draft_pick cycles 0..effective_count-1, never reaches champion index
--   • drafts.team_count constraint relaxed to allow any value 2-20

-- =============================================================================
-- 1. Relax the drafts.team_count check constraint
-- =============================================================================
ALTER TABLE public.drafts
  DROP CONSTRAINT IF EXISTS drafts_team_count_check;

ALTER TABLE public.drafts
  ADD CONSTRAINT drafts_team_count_check
  CHECK (team_count BETWEEN 2 AND 20);

-- =============================================================================
-- 2. schedule_draft_with_champion
-- =============================================================================
CREATE OR REPLACE FUNCTION public.schedule_draft_with_champion(
  p_season_id        uuid,
  p_team_count       integer,     -- TOTAL teams including the champion team
  p_draft_date       timestamptz,
  p_champion_players jsonb        -- [{position_bucket: N, player_id: "uuid"}, ...]
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_draft_id            uuid;
  v_champion_team_id    uuid;
  v_champion_player_ids uuid[];
  v_team_ids            uuid[];
  v_team_id             uuid;
  v_pick                jsonb;
  v_player_id           uuid;
  v_pos                 integer;
  v_effective_count     integer;   -- teams that actually draft (= total - 1)
  v_player              record;
  v_cap_num             integer;
  v_bucket              integer;
  v_pick_num            integer;
  v_i                   integer;
BEGIN
  v_effective_count := p_team_count - 1;

  -- Validate inputs
  IF v_effective_count < 2 THEN
    RETURN json_build_object('success', false, 'error', 'Need at least 3 total teams (2 drafting + 1 champion)');
  END IF;

  IF jsonb_array_length(p_champion_players) <> 6 THEN
    RETURN json_build_object('success', false, 'error', 'Exactly 6 champion players required (one per position)');
  END IF;

  -- Collect champion player IDs for exclusion from the regular draft pool
  SELECT ARRAY(
    SELECT (elem->>'player_id')::uuid
    FROM jsonb_array_elements(p_champion_players) elem
  ) INTO v_champion_player_ids;

  -- 1. Create draft record
  --    team_count = effective_count so snake draft cycles only non-champion teams
  INSERT INTO public.drafts (
    season_id, team_count, status, draft_date,
    current_round, current_pick_index, snake_direction
  )
  VALUES (
    p_season_id, v_effective_count, 'scheduled', p_draft_date,
    1, 0, 'forward'
  )
  RETURNING id INTO v_draft_id;

  -- 2. Create (effective_count) numbered regular teams first
  --    They will be sorted before champion team by created_at
  v_team_ids := ARRAY[]::uuid[];
  FOR v_i IN 1..v_effective_count LOOP
    INSERT INTO public.teams (season_id, name)
    VALUES (p_season_id, LPAD(v_i::text, 2, '0'))
    RETURNING id INTO v_team_id;
    v_team_ids := array_append(v_team_ids, v_team_id);
  END LOOP;

  -- 3. Assign captains (position bucket 1) to regular teams
  --    Lowest handicap active players, excluding champion players
  v_cap_num := 0;
  FOR v_player IN
    SELECT p.id
    FROM public.players p
    WHERE p.is_active = true
      AND p.id != ALL(v_champion_player_ids)
    ORDER BY p.index ASC
    LIMIT v_effective_count
  LOOP
    v_cap_num := v_cap_num + 1;
    INSERT INTO public.draft_picks (
      draft_id, team_id, player_id,
      round_number, pick_number, position_bucket, picked_at
    )
    VALUES (
      v_draft_id, v_team_ids[v_cap_num], v_player.id,
      1, v_cap_num, 1, NOW()
    );
  END LOOP;

  -- 4. Build pool for positions 2-6 (effective_count players per bucket)
  --    Exclude champion players and already-assigned captains
  FOR v_bucket IN 2..6 LOOP
    v_pick_num := 0;
    FOR v_player IN
      SELECT p.id
      FROM public.players p
      WHERE p.is_active = true
        AND p.id != ALL(v_champion_player_ids)
        AND NOT EXISTS (
          SELECT 1 FROM public.draft_picks dp
          WHERE dp.draft_id = v_draft_id
            AND dp.player_id = p.id
        )
      ORDER BY p.index ASC
      LIMIT v_effective_count
    LOOP
      v_pick_num := v_pick_num + 1;
      INSERT INTO public.draft_picks (
        draft_id, team_id, player_id,
        round_number, pick_number, position_bucket, picked_at
      )
      VALUES (
        v_draft_id, NULL, v_player.id,
        v_bucket, v_pick_num, v_bucket, NULL
      );
    END LOOP;
  END LOOP;

  -- 5. Create the "Defending Champions" team LAST
  --    created_at will be highest → index p_team_count-1 in sorted order
  --    → beyond the snake range (0..effective_count-1), never gets a draft turn
  INSERT INTO public.teams (season_id, name)
  VALUES (p_season_id, 'Defending Champions')
  RETURNING id INTO v_champion_team_id;

  -- 6. Pre-fill all 6 champion positions (all marked as picked)
  FOR v_pick IN SELECT * FROM jsonb_array_elements(p_champion_players) LOOP
    v_player_id := (v_pick->>'player_id')::uuid;
    v_pos       := (v_pick->>'position_bucket')::integer;

    INSERT INTO public.draft_picks (
      draft_id, team_id, player_id,
      round_number, pick_number, position_bucket, picked_at
    )
    VALUES (
      v_draft_id, v_champion_team_id, v_player_id,
      v_pos, v_pos, v_pos, NOW()
    );
  END LOOP;

  RETURN json_build_object('success', true, 'draft_id', v_draft_id);

EXCEPTION WHEN OTHERS THEN
  RETURN json_build_object('success', false, 'error', SQLERRM);
END;
$$;

GRANT EXECUTE ON FUNCTION public.schedule_draft_with_champion(uuid, integer, timestamptz, jsonb)
  TO authenticated;


-- =============================================================================
-- Verification query (run manually after deploying)
-- =============================================================================
-- SELECT
--   t.name AS team,
--   COUNT(dp.id) AS filled_positions,
--   bool_and(dp.team_id IS NOT NULL) AS all_assigned
-- FROM public.teams t
-- LEFT JOIN public.draft_picks dp ON dp.team_id = t.id
--   AND dp.draft_id = (SELECT id FROM public.drafts WHERE season_id = '<season_id>' LIMIT 1)
-- WHERE t.season_id = '<season_id>'
-- GROUP BY t.name
-- ORDER BY t.name;
