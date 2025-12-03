-- Migration: Player Merge Function
-- Date: 2025-12-02
-- Description: Adds the ability to merge two player records, updating all foreign key references
--              and allowing field-by-field selection of personal information.

-- ============================================================================
-- 1. Audit table for tracking merge operations
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.player_merge_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_player_id uuid NOT NULL,
  target_player_id uuid NOT NULL,
  source_player_snapshot jsonb NOT NULL,
  target_player_snapshot jsonb NOT NULL,
  field_overrides jsonb NOT NULL DEFAULT '{}'::jsonb,
  table_counts jsonb NOT NULL DEFAULT '{}'::jsonb,
  auth_action jsonb DEFAULT NULL,
  performed_by uuid REFERENCES auth.users(id),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.player_merge_audit IS 'Audit trail for player merge operations';
COMMENT ON COLUMN public.player_merge_audit.source_player_id IS 'The player ID that was merged and deleted';
COMMENT ON COLUMN public.player_merge_audit.target_player_id IS 'The player ID that was kept';
COMMENT ON COLUMN public.player_merge_audit.source_player_snapshot IS 'Full snapshot of source player before merge';
COMMENT ON COLUMN public.player_merge_audit.target_player_snapshot IS 'Full snapshot of target player before merge';
COMMENT ON COLUMN public.player_merge_audit.field_overrides IS 'Field overrides applied during merge';
COMMENT ON COLUMN public.player_merge_audit.table_counts IS 'Count of rows updated per table';
COMMENT ON COLUMN public.player_merge_audit.auth_action IS 'Details of auth mapping changes';

-- RLS for audit table
ALTER TABLE public.player_merge_audit ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can view merge audit" ON public.player_merge_audit;

CREATE POLICY "Admins can view merge audit" ON public.player_merge_audit
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM player_auth_mappings pam
      JOIN admins a ON a.player_id = pam.player_id
      WHERE pam.auth_user_id = auth.uid()
    )
  );

-- ============================================================================
-- 2. Helper function to apply field overrides to target player
-- ============================================================================
CREATE OR REPLACE FUNCTION public.apply_player_field_overrides(
  p_target_id uuid,
  p_overrides jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Only update fields that are explicitly provided in overrides
  UPDATE players
  SET
    name = COALESCE(p_overrides->>'name', name),
    email = CASE WHEN p_overrides ? 'email' THEN (p_overrides->>'email') ELSE email END,
    phone = CASE WHEN p_overrides ? 'phone' THEN (p_overrides->>'phone') ELSE phone END,
    handicap_index = CASE WHEN p_overrides ? 'handicap_index' THEN (p_overrides->>'handicap_index')::numeric ELSE handicap_index END,
    date_of_birth = CASE WHEN p_overrides ? 'date_of_birth' THEN (p_overrides->>'date_of_birth')::date ELSE date_of_birth END,
    updated_at = now()
  WHERE id = p_target_id;
END;
$$;

COMMENT ON FUNCTION public.apply_player_field_overrides IS 'Applies field overrides to a player record during merge';

-- ============================================================================
-- 3. Helper function to handle auth mappings during merge
-- ============================================================================
CREATE OR REPLACE FUNCTION public.handle_player_auth_mappings_merge(
  p_source_id uuid,
  p_target_id uuid,
  p_preferred_auth_user_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_source_mapping record;
  v_target_mapping record;
  v_result jsonb := '{}'::jsonb;
  v_moved_count int := 0;
  v_deleted_count int := 0;
  v_kept_auth_user_id uuid := NULL;
BEGIN
  -- Check if source has an auth mapping
  SELECT * INTO v_source_mapping
  FROM player_auth_mappings
  WHERE player_id = p_source_id;

  -- Check if target has an auth mapping
  SELECT * INTO v_target_mapping
  FROM player_auth_mappings
  WHERE player_id = p_target_id;

  IF v_source_mapping IS NOT NULL AND v_target_mapping IS NULL THEN
    -- Source has mapping, target doesn't: move source mapping to target
    UPDATE player_auth_mappings
    SET player_id = p_target_id, updated_at = now()
    WHERE player_id = p_source_id;
    
    v_moved_count := 1;
    v_kept_auth_user_id := v_source_mapping.auth_user_id;
    
  ELSIF v_source_mapping IS NOT NULL AND v_target_mapping IS NOT NULL THEN
    -- Both have mappings: decide which to keep
    IF p_preferred_auth_user_id IS NOT NULL THEN
      IF p_preferred_auth_user_id = v_source_mapping.auth_user_id THEN
        -- Keep source's auth user, delete target's mapping, move source to target
        DELETE FROM player_auth_mappings WHERE player_id = p_target_id;
        UPDATE player_auth_mappings
        SET player_id = p_target_id, updated_at = now()
        WHERE player_id = p_source_id;
        
        v_moved_count := 1;
        v_deleted_count := 1;
        v_kept_auth_user_id := v_source_mapping.auth_user_id;
      ELSE
        -- Keep target's auth user, delete source's mapping
        DELETE FROM player_auth_mappings WHERE player_id = p_source_id;
        
        v_deleted_count := 1;
        v_kept_auth_user_id := v_target_mapping.auth_user_id;
      END IF;
    ELSE
      -- No preference: keep target's mapping, delete source's
      DELETE FROM player_auth_mappings WHERE player_id = p_source_id;
      
      v_deleted_count := 1;
      v_kept_auth_user_id := v_target_mapping.auth_user_id;
    END IF;
    
  ELSIF v_source_mapping IS NULL AND v_target_mapping IS NOT NULL THEN
    -- Only target has mapping: nothing to do
    v_kept_auth_user_id := v_target_mapping.auth_user_id;
  END IF;
  -- If neither has mapping, nothing to do

  v_result := jsonb_build_object(
    'moved', v_moved_count,
    'deleted', v_deleted_count,
    'kept_auth_user_id', v_kept_auth_user_id
  );

  RETURN v_result;
END;
$$;

COMMENT ON FUNCTION public.handle_player_auth_mappings_merge IS 'Handles auth mapping consolidation during player merge';

-- ============================================================================
-- 4. Helper function to update player IDs in tournament_session_matches metadata
-- ============================================================================
CREATE OR REPLACE FUNCTION public.update_session_match_metadata_player_ids(
  p_source_id uuid,
  p_target_id uuid
)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_match record;
  v_updated_count int := 0;
  v_new_metadata jsonb;
  v_home_players jsonb;
  v_away_players jsonb;
  v_player jsonb;
  v_new_home_players jsonb := '[]'::jsonb;
  v_new_away_players jsonb := '[]'::jsonb;
  v_changed boolean;
BEGIN
  -- Loop through all session matches that might contain the source player ID
  FOR v_match IN
    SELECT id, metadata
    FROM tournament_session_matches
    WHERE metadata IS NOT NULL
      AND (
        metadata::text LIKE '%' || p_source_id::text || '%'
      )
  LOOP
    v_changed := false;
    v_new_metadata := v_match.metadata;
    v_home_players := COALESCE(v_match.metadata->'home_players', '[]'::jsonb);
    v_away_players := COALESCE(v_match.metadata->'away_players', '[]'::jsonb);
    v_new_home_players := '[]'::jsonb;
    v_new_away_players := '[]'::jsonb;

    -- Process home_players array
    FOR v_player IN SELECT * FROM jsonb_array_elements(v_home_players)
    LOOP
      IF (v_player->>'player_id')::uuid = p_source_id THEN
        v_player := jsonb_set(v_player, '{player_id}', to_jsonb(p_target_id::text));
        v_changed := true;
      END IF;
      v_new_home_players := v_new_home_players || v_player;
    END LOOP;

    -- Process away_players array
    FOR v_player IN SELECT * FROM jsonb_array_elements(v_away_players)
    LOOP
      IF (v_player->>'player_id')::uuid = p_source_id THEN
        v_player := jsonb_set(v_player, '{player_id}', to_jsonb(p_target_id::text));
        v_changed := true;
      END IF;
      v_new_away_players := v_new_away_players || v_player;
    END LOOP;

    IF v_changed THEN
      v_new_metadata := jsonb_set(v_new_metadata, '{home_players}', v_new_home_players);
      v_new_metadata := jsonb_set(v_new_metadata, '{away_players}', v_new_away_players);
      
      UPDATE tournament_session_matches
      SET metadata = v_new_metadata, updated_at = now()
      WHERE id = v_match.id;
      
      v_updated_count := v_updated_count + 1;
    END IF;
  END LOOP;

  RETURN v_updated_count;
END;
$$;

COMMENT ON FUNCTION public.update_session_match_metadata_player_ids IS 'Updates player IDs embedded in tournament_session_matches metadata JSON';

-- ============================================================================
-- 5. Main merge_players function
-- ============================================================================
CREATE OR REPLACE FUNCTION public.merge_players(
  p_source_player_id uuid,
  p_target_player_id uuid,
  p_field_overrides jsonb DEFAULT '{}'::jsonb,
  p_preferred_auth_user_id uuid DEFAULT NULL,
  p_dry_run boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean;
  v_source_player players%ROWTYPE;
  v_target_player players%ROWTYPE;
  v_counts jsonb := '{}'::jsonb;
  v_auth_result jsonb;
  v_row_count int;
  v_warnings text[] := '{}';
  v_source_snapshot jsonb;
  v_target_snapshot jsonb;
BEGIN
  -- ========================================
  -- Admin authorization check
  -- ========================================
  SELECT EXISTS (
    SELECT 1 
    FROM player_auth_mappings pam
    JOIN admins a ON a.player_id = pam.player_id
    WHERE pam.auth_user_id = auth.uid()
  ) INTO v_is_admin;
  
  IF NOT v_is_admin THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Unauthorized: Admin access required'
    );
  END IF;

  -- ========================================
  -- Validation
  -- ========================================
  IF p_source_player_id = p_target_player_id THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Source and target player IDs must be different'
    );
  END IF;

  SELECT * INTO v_source_player FROM players WHERE id = p_source_player_id;
  SELECT * INTO v_target_player FROM players WHERE id = p_target_player_id;

  IF v_source_player IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Source player not found'
    );
  END IF;

  IF v_target_player IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Target player not found'
    );
  END IF;

  -- Capture snapshots for audit
  v_source_snapshot := to_jsonb(v_source_player);
  v_target_snapshot := to_jsonb(v_target_player);

  -- ========================================
  -- Dry run: use savepoint
  -- ========================================
  IF p_dry_run THEN
    -- We'll do all the work then rollback at the end
    NULL; -- Placeholder, actual savepoint handled by transaction
  END IF;

  -- ========================================
  -- Apply field overrides to target player
  -- ========================================
  IF p_field_overrides != '{}'::jsonb THEN
    PERFORM apply_player_field_overrides(p_target_player_id, p_field_overrides);
  END IF;

  -- ========================================
  -- Update foreign key references in all tables
  -- ========================================

  -- scores.player_id and scores.opponent_id (if table exists)
  BEGIN
    UPDATE scores SET player_id = p_target_player_id WHERE player_id = p_source_player_id;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('scores.player_id', v_row_count);

    UPDATE scores SET opponent_id = p_target_player_id WHERE opponent_id = p_source_player_id;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('scores.opponent_id', v_row_count);
  EXCEPTION WHEN undefined_table OR undefined_column THEN
    NULL; -- Table or column doesn't exist, skip
  END;

  -- players_match_scores.player_id (if table exists)
  BEGIN
    UPDATE players_match_scores SET player_id = p_target_player_id WHERE player_id = p_source_player_id;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('players_match_scores', v_row_count);
  EXCEPTION WHEN undefined_table OR undefined_column THEN
    NULL;
  END;

  -- player_matches.player_id and player_matches.opponent_id (if table exists)
  BEGIN
    UPDATE player_matches SET player_id = p_target_player_id WHERE player_id = p_source_player_id;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('player_matches.player_id', v_row_count);

    UPDATE player_matches SET opponent_id = p_target_player_id WHERE opponent_id = p_source_player_id;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('player_matches.opponent_id', v_row_count);
  EXCEPTION WHEN undefined_table OR undefined_column THEN
    NULL;
  END;

  -- player_statistics_base.player_id (if exists)
  BEGIN
    UPDATE player_statistics_base SET player_id = p_target_player_id WHERE player_id = p_source_player_id;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('player_statistics_base', v_row_count);
  EXCEPTION WHEN undefined_table THEN
    NULL; -- Table doesn't exist, skip
  END;

  -- player_season_recap.player_id
  BEGIN
    -- Handle unique constraint (season_id, player_id)
    DELETE FROM player_season_recap psr_source
    WHERE psr_source.player_id = p_source_player_id
      AND EXISTS (
        SELECT 1 FROM player_season_recap psr_target
        WHERE psr_target.player_id = p_target_player_id
          AND psr_target.season_id = psr_source.season_id
      );
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    IF v_row_count > 0 THEN
      v_warnings := array_append(v_warnings, 'Deleted ' || v_row_count || ' duplicate player_season_recap rows');
    END IF;
    
    UPDATE player_season_recap SET player_id = p_target_player_id WHERE player_id = p_source_player_id;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('player_season_recap', v_row_count);
  EXCEPTION WHEN undefined_table THEN
    NULL;
  END;

  -- player_season_tee_preferences.player_id
  BEGIN
    -- Handle unique constraint (player_id, season_id)
    DELETE FROM player_season_tee_preferences pstp_source
    WHERE pstp_source.player_id = p_source_player_id
      AND EXISTS (
        SELECT 1 FROM player_season_tee_preferences pstp_target
        WHERE pstp_target.player_id = p_target_player_id
          AND pstp_target.season_id = pstp_source.season_id
      );
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    IF v_row_count > 0 THEN
      v_warnings := array_append(v_warnings, 'Deleted ' || v_row_count || ' duplicate player_season_tee_preferences rows');
    END IF;
    
    UPDATE player_season_tee_preferences SET player_id = p_target_player_id WHERE player_id = p_source_player_id;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('player_season_tee_preferences', v_row_count);
  EXCEPTION WHEN undefined_table THEN
    NULL;
  END;

  -- team_players.player_id
  BEGIN
    -- Handle unique constraint (team_id, player_id) - delete source if target already on same team
    DELETE FROM team_players tp_source
    WHERE tp_source.player_id = p_source_player_id
      AND EXISTS (
        SELECT 1 FROM team_players tp_target
        WHERE tp_target.player_id = p_target_player_id
          AND tp_target.team_id = tp_source.team_id
      );
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    IF v_row_count > 0 THEN
      v_warnings := array_append(v_warnings, 'Deleted ' || v_row_count || ' duplicate team_players rows (same team)');
    END IF;
    
    UPDATE team_players SET player_id = p_target_player_id WHERE player_id = p_source_player_id;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('team_players', v_row_count);
  EXCEPTION WHEN undefined_table THEN
    NULL;
  END;

  -- tournament_players.player_id
  BEGIN
    -- Handle unique constraint if any (tournament_id, player_id)
    DELETE FROM tournament_players tp_source
    WHERE tp_source.player_id = p_source_player_id
      AND EXISTS (
        SELECT 1 FROM tournament_players tp_target
        WHERE tp_target.player_id = p_target_player_id
          AND tp_target.tournament_id = tp_source.tournament_id
      );
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    IF v_row_count > 0 THEN
      v_warnings := array_append(v_warnings, 'Deleted ' || v_row_count || ' duplicate tournament_players rows');
    END IF;
    
    UPDATE tournament_players SET player_id = p_target_player_id WHERE player_id = p_source_player_id;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('tournament_players', v_row_count);
  EXCEPTION WHEN undefined_table THEN
    NULL;
  END;

  -- tournament_scores.player_id
  BEGIN
    UPDATE tournament_scores SET player_id = p_target_player_id WHERE player_id = p_source_player_id;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('tournament_scores', v_row_count);
  EXCEPTION WHEN undefined_table THEN
    NULL;
  END;

  -- tournament_hole_scores.player_id
  BEGIN
    UPDATE tournament_hole_scores SET player_id = p_target_player_id WHERE player_id = p_source_player_id;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('tournament_hole_scores', v_row_count);
  EXCEPTION WHEN undefined_table THEN
    NULL;
  END;

  -- tournament_player_match_scores.player_id
  BEGIN
    UPDATE tournament_player_match_scores SET player_id = p_target_player_id WHERE player_id = p_source_player_id;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('tournament_player_match_scores', v_row_count);
  EXCEPTION WHEN undefined_table THEN
    NULL;
  END;

  -- tournament_player_points.player_id
  BEGIN
    UPDATE tournament_player_points SET player_id = p_target_player_id WHERE player_id = p_source_player_id;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('tournament_player_points', v_row_count);
  EXCEPTION WHEN undefined_table THEN
    NULL;
  END;

  -- tournament_match_results confirmation fields
  BEGIN
    UPDATE tournament_match_results SET home_confirmed_by = p_target_player_id WHERE home_confirmed_by = p_source_player_id;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('tournament_match_results.home_confirmed_by', v_row_count);
    
    UPDATE tournament_match_results SET away_confirmed_by = p_target_player_id WHERE away_confirmed_by = p_source_player_id;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('tournament_match_results.away_confirmed_by', v_row_count);
  EXCEPTION WHEN undefined_table THEN
    NULL;
  END;

  -- historical_scorecards.player_id (if exists)
  BEGIN
    UPDATE historical_scorecards SET player_id = p_target_player_id WHERE player_id = p_source_player_id;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('historical_scorecards', v_row_count);
  EXCEPTION WHEN undefined_table THEN
    NULL;
  END;

  -- player_side_games (if exists)
  BEGIN
    UPDATE player_side_games SET player_id = p_target_player_id WHERE player_id = p_source_player_id;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('player_side_games', v_row_count);
  EXCEPTION WHEN undefined_table THEN
    NULL;
  END;

  -- ========================================
  -- Update JSON metadata in tournament_session_matches
  -- ========================================
  v_row_count := update_session_match_metadata_player_ids(p_source_player_id, p_target_player_id);
  v_counts := v_counts || jsonb_build_object('tournament_session_matches_metadata', v_row_count);

  -- ========================================
  -- Handle auth mappings
  -- ========================================
  v_auth_result := handle_player_auth_mappings_merge(p_source_player_id, p_target_player_id, p_preferred_auth_user_id);
  v_counts := v_counts || jsonb_build_object('player_auth_mappings', v_auth_result);

  -- ========================================
  -- Delete source player
  -- ========================================
  DELETE FROM players WHERE id = p_source_player_id;
  GET DIAGNOSTICS v_row_count = ROW_COUNT;
  v_counts := v_counts || jsonb_build_object('players_deleted', v_row_count);

  -- ========================================
  -- Handle dry run rollback
  -- ========================================
  IF p_dry_run THEN
    -- Rollback all changes by raising an exception that we catch
    RAISE EXCEPTION 'DRY_RUN_ROLLBACK';
  END IF;

  -- ========================================
  -- Insert audit record (only if not dry run)
  -- ========================================
  INSERT INTO player_merge_audit (
    source_player_id,
    target_player_id,
    source_player_snapshot,
    target_player_snapshot,
    field_overrides,
    table_counts,
    auth_action,
    performed_by,
    notes
  ) VALUES (
    p_source_player_id,
    p_target_player_id,
    v_source_snapshot,
    v_target_snapshot,
    p_field_overrides,
    v_counts,
    v_auth_result,
    auth.uid(),
    CASE WHEN array_length(v_warnings, 1) > 0 THEN array_to_string(v_warnings, '; ') ELSE NULL END
  );

  RETURN jsonb_build_object(
    'success', true,
    'dry_run', false,
    'source_player_id', p_source_player_id,
    'target_player_id', p_target_player_id,
    'field_overrides_applied', p_field_overrides,
    'table_updates', v_counts,
    'warnings', to_jsonb(v_warnings)
  );

EXCEPTION
  WHEN OTHERS THEN
    IF SQLERRM = 'DRY_RUN_ROLLBACK' THEN
      -- This is expected for dry run - return the counts we collected
      RETURN jsonb_build_object(
        'success', true,
        'dry_run', true,
        'source_player_id', p_source_player_id,
        'target_player_id', p_target_player_id,
        'field_overrides_applied', p_field_overrides,
        'table_updates', v_counts,
        'warnings', to_jsonb(v_warnings)
      );
    ELSE
      -- Real error
      RETURN jsonb_build_object(
        'success', false,
        'error', SQLERRM,
        'detail', SQLSTATE
      );
    END IF;
END;
$$;

COMMENT ON FUNCTION public.merge_players IS 'Merges two player records, updating all foreign key references. Supports field-by-field overrides and dry-run mode.';

-- ============================================================================
-- 6. Grant permissions
-- ============================================================================
GRANT EXECUTE ON FUNCTION public.merge_players(uuid, uuid, jsonb, uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.apply_player_field_overrides(uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.handle_player_auth_mappings_merge(uuid, uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_session_match_metadata_player_ids(uuid, uuid) TO authenticated;

-- ============================================================================
-- 7. Helper RPC to get player references count (for UI preview)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_player_reference_counts(p_player_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_counts jsonb := '{}'::jsonb;
  v_count int;
BEGIN
  -- scores (may not exist or have different columns)
  BEGIN
    SELECT COUNT(*) INTO v_count FROM scores WHERE player_id = p_player_id OR opponent_id = p_player_id;
    v_counts := v_counts || jsonb_build_object('scores', v_count);
  EXCEPTION WHEN undefined_table OR undefined_column THEN NULL;
  END;

  -- players_match_scores
  BEGIN
    SELECT COUNT(*) INTO v_count FROM players_match_scores WHERE player_id = p_player_id;
    v_counts := v_counts || jsonb_build_object('players_match_scores', v_count);
  EXCEPTION WHEN undefined_table OR undefined_column THEN NULL;
  END;

  -- player_matches
  BEGIN
    SELECT COUNT(*) INTO v_count FROM player_matches WHERE player_id = p_player_id OR opponent_id = p_player_id;
    v_counts := v_counts || jsonb_build_object('player_matches', v_count);
  EXCEPTION WHEN undefined_table OR undefined_column THEN NULL;
  END;

  -- team_players
  BEGIN
    SELECT COUNT(*) INTO v_count FROM team_players WHERE player_id = p_player_id;
    v_counts := v_counts || jsonb_build_object('team_players', v_count);
  EXCEPTION WHEN undefined_table OR undefined_column THEN NULL;
  END;

  -- tournament_players
  BEGIN
    SELECT COUNT(*) INTO v_count FROM tournament_players WHERE player_id = p_player_id;
    v_counts := v_counts || jsonb_build_object('tournament_players', v_count);
  EXCEPTION WHEN undefined_table OR undefined_column THEN NULL;
  END;

  -- player_auth_mappings
  BEGIN
    SELECT COUNT(*) INTO v_count FROM player_auth_mappings WHERE player_id = p_player_id;
    v_counts := v_counts || jsonb_build_object('player_auth_mappings', v_count);
  EXCEPTION WHEN undefined_table OR undefined_column THEN NULL;
  END;

  -- player_season_recap
  BEGIN
    SELECT COUNT(*) INTO v_count FROM player_season_recap WHERE player_id = p_player_id;
    v_counts := v_counts || jsonb_build_object('player_season_recap', v_count);
  EXCEPTION WHEN undefined_table OR undefined_column THEN NULL;
  END;

  -- tournament_player_points
  BEGIN
    SELECT COUNT(*) INTO v_count FROM tournament_player_points WHERE player_id = p_player_id;
    v_counts := v_counts || jsonb_build_object('tournament_player_points', v_count);
  EXCEPTION WHEN undefined_table OR undefined_column THEN NULL;
  END;

  -- tournament match confirmations (tournament_match_results.confirmed_by columns)
  BEGIN
    SELECT (
      COALESCE((SELECT COUNT(*) FROM tournament_match_results WHERE home_confirmed_by = p_player_id), 0) +
      COALESCE((SELECT COUNT(*) FROM tournament_match_results WHERE away_confirmed_by = p_player_id), 0)
    ) INTO v_count;
    v_counts := v_counts || jsonb_build_object('tournament_match_results', v_count);
  EXCEPTION WHEN undefined_table OR undefined_column THEN NULL;
  END;

  -- tournament_session_matches metadata references (home_players/away_players arrays)
  BEGIN
    SELECT COALESCE(SUM(cnt), 0) INTO v_count
    FROM (
      SELECT COUNT(*) AS cnt
      FROM tournament_session_matches tsm
      CROSS JOIN LATERAL jsonb_array_elements(COALESCE(tsm.metadata->'home_players', '[]'::jsonb)) hp
      WHERE hp->>'player_id' = p_player_id::text
      UNION ALL
      SELECT COUNT(*) AS cnt
      FROM tournament_session_matches tsm
      CROSS JOIN LATERAL jsonb_array_elements(COALESCE(tsm.metadata->'away_players', '[]'::jsonb)) ap
      WHERE ap->>'player_id' = p_player_id::text
    ) refs;
    v_counts := v_counts || jsonb_build_object('tournament_session_matches_metadata', v_count);
  EXCEPTION WHEN undefined_table OR undefined_column THEN NULL;
  END;

  -- tournament_hole_scores
  BEGIN
    SELECT COUNT(*) INTO v_count FROM tournament_hole_scores WHERE player_id = p_player_id;
    v_counts := v_counts || jsonb_build_object('tournament_hole_scores', v_count);
  EXCEPTION WHEN undefined_table OR undefined_column THEN NULL;
  END;

  -- tournament_player_match_scores
  BEGIN
    SELECT COUNT(*) INTO v_count FROM tournament_player_match_scores WHERE player_id = p_player_id;
    v_counts := v_counts || jsonb_build_object('tournament_player_match_scores', v_count);
  EXCEPTION WHEN undefined_table OR undefined_column THEN NULL;
  END;

  -- historical_scorecards
  BEGIN
    SELECT COUNT(*) INTO v_count FROM historical_scorecards WHERE player_id = p_player_id;
    v_counts := v_counts || jsonb_build_object('historical_scorecards', v_count);
  EXCEPTION WHEN undefined_table OR undefined_column THEN NULL;
  END;

  RETURN v_counts;
END;
$$;

COMMENT ON FUNCTION public.get_player_reference_counts IS 'Returns counts of references to a player across all tables. Useful for merge preview.';

GRANT EXECUTE ON FUNCTION public.get_player_reference_counts(uuid) TO authenticated;
