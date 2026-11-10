-- Fix merge_players to handle duplicate player_statistics_base rows.
-- Previously did a plain UPDATE which failed with unique constraint violation
-- when the target player already had a stats row. Now deletes the source row
-- first (same pattern used for player_season_recap, team_players, etc.)
-- since stats are recalculated via refresh_player_statistics_base anyway.

CREATE OR REPLACE FUNCTION public.merge_players(p_source_player_id uuid, p_target_player_id uuid, p_field_overrides jsonb DEFAULT '{}'::jsonb, p_preferred_auth_user_id uuid DEFAULT NULL::uuid, p_dry_run boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  SELECT EXISTS (
    SELECT 1
    FROM player_auth_mappings pam
    JOIN admins a ON a.player_id = pam.player_id
    WHERE pam.auth_user_id = auth.uid()
  ) INTO v_is_admin;

  IF NOT v_is_admin THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized: Admin access required');
  END IF;

  IF p_source_player_id = p_target_player_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'Source and target player IDs must be different');
  END IF;

  SELECT * INTO v_source_player FROM players WHERE id = p_source_player_id;
  SELECT * INTO v_target_player FROM players WHERE id = p_target_player_id;

  IF v_source_player IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Source player not found');
  END IF;

  IF v_target_player IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Target player not found');
  END IF;

  v_source_snapshot := to_jsonb(v_source_player);
  v_target_snapshot := to_jsonb(v_target_player);

  IF p_field_overrides != '{}'::jsonb THEN
    PERFORM apply_player_field_overrides(p_target_player_id, p_field_overrides);
  END IF;

  -- If source player was active, ensure target player is also active after merge
  IF v_source_player.is_active THEN
    UPDATE players SET is_active = true WHERE id = p_target_player_id AND NOT is_active;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    IF v_row_count > 0 THEN
      v_warnings := array_append(v_warnings, 'Target player set to active (inherited from active source player)');
    END IF;
  END IF;

  BEGIN
    UPDATE scores SET player_id = p_target_player_id WHERE player_id = p_source_player_id;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('scores.player_id', v_row_count);
    UPDATE scores SET opponent_id = p_target_player_id WHERE opponent_id = p_source_player_id;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('scores.opponent_id', v_row_count);
  EXCEPTION WHEN undefined_table OR undefined_column THEN NULL;
  END;

  BEGIN
    UPDATE players_match_scores SET player_id = p_target_player_id WHERE player_id = p_source_player_id;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('players_match_scores', v_row_count);
  EXCEPTION WHEN undefined_table OR undefined_column THEN NULL;
  END;

  BEGIN
    UPDATE player_matches SET player_id = p_target_player_id WHERE player_id = p_source_player_id;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('player_matches.player_id', v_row_count);
    UPDATE player_matches SET opponent_id = p_target_player_id WHERE opponent_id = p_source_player_id;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('player_matches.opponent_id', v_row_count);
  EXCEPTION WHEN undefined_table OR undefined_column THEN NULL;
  END;

  -- player_statistics_base: delete source row if target already has one,
  -- then move source row to target if it existed alone.
  -- Stats recalculate automatically via refresh_player_statistics_base.
  BEGIN
    DELETE FROM player_statistics_base
    WHERE player_id = p_source_player_id
      AND EXISTS (SELECT 1 FROM player_statistics_base WHERE player_id = p_target_player_id);
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    IF v_row_count > 0 THEN
      v_warnings := array_append(v_warnings, 'Deleted duplicate player_statistics_base row (will recalculate for target)');
    END IF;

    UPDATE player_statistics_base SET player_id = p_target_player_id WHERE player_id = p_source_player_id;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('player_statistics_base', v_row_count);
  EXCEPTION WHEN undefined_table THEN NULL;
  END;

  BEGIN
    DELETE FROM player_season_recap psr_source
    WHERE psr_source.player_id = p_source_player_id
      AND EXISTS (SELECT 1 FROM player_season_recap psr_target WHERE psr_target.player_id = p_target_player_id AND psr_target.season_id = psr_source.season_id);
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    IF v_row_count > 0 THEN
      v_warnings := array_append(v_warnings, 'Deleted ' || v_row_count || ' duplicate player_season_recap rows');
    END IF;
    UPDATE player_season_recap SET player_id = p_target_player_id WHERE player_id = p_source_player_id;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('player_season_recap', v_row_count);
  EXCEPTION WHEN undefined_table THEN NULL;
  END;

  BEGIN
    DELETE FROM player_season_tee_preferences pstp_source
    WHERE pstp_source.player_id = p_source_player_id
      AND EXISTS (SELECT 1 FROM player_season_tee_preferences pstp_target WHERE pstp_target.player_id = p_target_player_id AND pstp_target.season_id = pstp_source.season_id);
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    IF v_row_count > 0 THEN
      v_warnings := array_append(v_warnings, 'Deleted ' || v_row_count || ' duplicate player_season_tee_preferences rows');
    END IF;
    UPDATE player_season_tee_preferences SET player_id = p_target_player_id WHERE player_id = p_source_player_id;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('player_season_tee_preferences', v_row_count);
  EXCEPTION WHEN undefined_table THEN NULL;
  END;

  BEGIN
    DELETE FROM team_players tp_source
    WHERE tp_source.player_id = p_source_player_id
      AND EXISTS (SELECT 1 FROM team_players tp_target WHERE tp_target.player_id = p_target_player_id AND tp_target.team_id = tp_source.team_id);
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    IF v_row_count > 0 THEN
      v_warnings := array_append(v_warnings, 'Deleted ' || v_row_count || ' duplicate team_players rows (same team)');
    END IF;
    UPDATE team_players SET player_id = p_target_player_id WHERE player_id = p_source_player_id;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('team_players', v_row_count);
  EXCEPTION WHEN undefined_table THEN NULL;
  END;

  BEGIN
    DELETE FROM tournament_players tp_source
    WHERE tp_source.player_id = p_source_player_id
      AND EXISTS (SELECT 1 FROM tournament_players tp_target WHERE tp_target.player_id = p_target_player_id AND tp_target.tournament_id = tp_source.tournament_id);
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    IF v_row_count > 0 THEN
      v_warnings := array_append(v_warnings, 'Deleted ' || v_row_count || ' duplicate tournament_players rows');
    END IF;
    UPDATE tournament_players SET player_id = p_target_player_id WHERE player_id = p_source_player_id;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('tournament_players', v_row_count);
  EXCEPTION WHEN undefined_table THEN NULL;
  END;

  BEGIN
    UPDATE tournament_scores SET player_id = p_target_player_id WHERE player_id = p_source_player_id;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('tournament_scores', v_row_count);
  EXCEPTION WHEN undefined_table THEN NULL;
  END;

  BEGIN
    UPDATE tournament_hole_scores SET player_id = p_target_player_id WHERE player_id = p_source_player_id;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('tournament_hole_scores', v_row_count);
  EXCEPTION WHEN undefined_table THEN NULL;
  END;

  BEGIN
    UPDATE tournament_player_match_scores SET player_id = p_target_player_id WHERE player_id = p_source_player_id;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('tournament_player_match_scores', v_row_count);
  EXCEPTION WHEN undefined_table THEN NULL;
  END;

  BEGIN
    UPDATE tournament_player_points SET player_id = p_target_player_id WHERE player_id = p_source_player_id;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('tournament_player_points', v_row_count);
  EXCEPTION WHEN undefined_table THEN NULL;
  END;

  BEGIN
    UPDATE tournament_match_results SET home_confirmed_by = p_target_player_id WHERE home_confirmed_by = p_source_player_id;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('tournament_match_results.home_confirmed_by', v_row_count);
    UPDATE tournament_match_results SET away_confirmed_by = p_target_player_id WHERE away_confirmed_by = p_source_player_id;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('tournament_match_results.away_confirmed_by', v_row_count);
  EXCEPTION WHEN undefined_table THEN NULL;
  END;

  BEGIN
    UPDATE historical_scorecards SET player_id = p_target_player_id WHERE player_id = p_source_player_id;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('historical_scorecards', v_row_count);
  EXCEPTION WHEN undefined_table THEN NULL;
  END;

  BEGIN
    UPDATE player_side_games SET player_id = p_target_player_id WHERE player_id = p_source_player_id;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('player_side_games', v_row_count);
  EXCEPTION WHEN undefined_table THEN NULL;
  END;

  v_row_count := update_session_match_metadata_player_ids(p_source_player_id, p_target_player_id);
  v_counts := v_counts || jsonb_build_object('tournament_session_matches_metadata', v_row_count);

  v_auth_result := handle_player_auth_mappings_merge(p_source_player_id, p_target_player_id, p_preferred_auth_user_id);
  v_counts := v_counts || jsonb_build_object('player_auth_mappings', v_auth_result);

  DELETE FROM players WHERE id = p_source_player_id;
  GET DIAGNOSTICS v_row_count = ROW_COUNT;
  v_counts := v_counts || jsonb_build_object('players_deleted', v_row_count);

  IF p_dry_run THEN
    RAISE EXCEPTION 'DRY_RUN_ROLLBACK';
  END IF;

  INSERT INTO player_merge_audit (
    source_player_id, target_player_id, source_player_snapshot, target_player_snapshot,
    field_overrides, table_counts, auth_action, performed_by, notes
  ) VALUES (
    p_source_player_id, p_target_player_id, v_source_snapshot, v_target_snapshot,
    p_field_overrides, v_counts, v_auth_result, auth.uid(),
    CASE WHEN array_length(v_warnings, 1) > 0 THEN array_to_string(v_warnings, '; ') ELSE NULL END
  );

  RETURN jsonb_build_object(
    'success', true, 'dry_run', false,
    'source_player_id', p_source_player_id, 'target_player_id', p_target_player_id,
    'field_overrides_applied', p_field_overrides, 'table_updates', v_counts, 'warnings', to_jsonb(v_warnings)
  );

EXCEPTION
  WHEN OTHERS THEN
    IF SQLERRM = 'DRY_RUN_ROLLBACK' THEN
      RETURN jsonb_build_object(
        'success', true, 'dry_run', true,
        'source_player_id', p_source_player_id, 'target_player_id', p_target_player_id,
        'field_overrides_applied', p_field_overrides, 'table_updates', v_counts, 'warnings', to_jsonb(v_warnings)
      );
    ELSE
      RETURN jsonb_build_object('success', false, 'error', SQLERRM, 'detail', SQLSTATE);
    END IF;
END;
$function$
