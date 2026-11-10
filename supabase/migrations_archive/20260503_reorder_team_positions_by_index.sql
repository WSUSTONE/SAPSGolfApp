-- Migration: reorder_team_positions_by_index RPC
-- Date: 2026-05-03
--
-- Resorts all players on a team by handicap index (ascending, nulls last),
-- updating team_players.position to contiguous integers starting at 1.
-- Used at the end of a scoring period (e.g., after week 4) to re-rank
-- lineups before the next half of the season.
--
-- Callers:
--   - Admin UI "Reorder Team Positions" button (TestDataTools.tsx)
--   - Admin UI "Reorder All Teams in Season" button (TestDataTools.tsx)
--   - TeamPositionService.reorderTeamPositionsByIndex() in packages/core

CREATE OR REPLACE FUNCTION public.reorder_team_positions_by_index(
  p_team_id  uuid,
  p_season_id uuid DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_player        RECORD;
  v_position      INTEGER := 1;
  v_updated_count INTEGER := 0;
  v_temp_offset   INTEGER := 1000;
  v_team_exists   BOOLEAN := FALSE;
BEGIN
  -- Validate team exists and optionally check season
  IF p_season_id IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM teams
      WHERE id = p_team_id AND season_id = p_season_id
    ) INTO v_team_exists;

    IF NOT v_team_exists THEN
      RETURN json_build_object(
        'success', false,
        'error', 'Team not found in specified season',
        'team_id', p_team_id,
        'season_id', p_season_id
      );
    END IF;
  ELSE
    SELECT EXISTS (
      SELECT 1 FROM teams WHERE id = p_team_id
    ) INTO v_team_exists;

    IF NOT v_team_exists THEN
      RETURN json_build_object(
        'success', false,
        'error', 'Team not found',
        'team_id', p_team_id
      );
    END IF;
  END IF;

  RAISE NOTICE 'Starting reorder for team: %, season: %', p_team_id, p_season_id;

  -- Phase 1: Move all players to temporary positions to avoid unique constraint
  -- violations when final positions are assigned in the next phase.
  UPDATE team_players
  SET position = position + v_temp_offset
  WHERE team_id = p_team_id;

  GET DIAGNOSTICS v_updated_count = ROW_COUNT;
  RAISE NOTICE 'Moved % players to temporary positions', v_updated_count;

  v_position      := 1;
  v_updated_count := 0;

  -- Phase 2: Assign final positions ordered by index ascending (better players
  -- get lower position numbers). Null indexes sort last; ties broken by name
  -- then id for determinism.
  FOR v_player IN
    SELECT tp.id, tp.player_id, p.name, p.index
    FROM team_players tp
    JOIN players p ON tp.player_id = p.id
    WHERE tp.team_id = p_team_id
    ORDER BY
      COALESCE(p.index, 999) ASC,
      p.name ASC,
      p.id ASC
  LOOP
    UPDATE team_players
    SET position = v_position
    WHERE id = v_player.id;

    RAISE NOTICE 'Updated player % (index: %) to position %', v_player.name, v_player.index, v_position;

    v_position      := v_position + 1;
    v_updated_count := v_updated_count + 1;
  END LOOP;

  RAISE NOTICE 'Completed reorder: % players updated', v_updated_count;

  RETURN json_build_object(
    'success', true,
    'updated_count', v_updated_count,
    'message', format('Team positions reordered successfully. Updated %s players.', v_updated_count),
    'team_id', p_team_id
  );

EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'Error in reorder_team_positions_by_index: %', SQLERRM;
    RETURN json_build_object(
      'success', false,
      'error', SQLERRM,
      'team_id', p_team_id,
      'sqlstate', SQLSTATE
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.reorder_team_positions_by_index(uuid, uuid) TO authenticated;
