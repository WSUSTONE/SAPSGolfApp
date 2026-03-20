-- ─────────────────────────────────────────────────────────────────────────────
-- delete_season(p_season_id uuid)
--
-- Permanently deletes a season and ALL related data in the correct FK order.
-- Unlike reset_test_season this also deletes the seasons row itself, and has
-- no "test" name restriction — the UI must handle confirmation.
--
-- Deletion order (child → parent, matching reset_test_season):
--   scores                   (via match_id → matches → season_id)
--   player_matches           (via match_id → matches → season_id)
--   matches                  (via season_id)
--   team_players             (via team_id → teams → season_id)
--   drafts / draft_picks     (via season_id)
--   team_season_recap        (via season_id)
--   player_season_recap      (via season_id)
--   player_season_statistics (via season_id, if exists)
--   player_statistics_base   (via season_id, if exists)
--   season_signups           (via season_id)
--   player_season_tee_preferences (via season_id)
--   tournaments              (via season_id — cascades to tournament_players,
--                              tournament_rounds, tournament_scores, etc.)
--   teams                    (via season_id)
--   seasons                  (the row itself)
--
-- Returns: jsonb {
--   success:               boolean,
--   season_id:             uuid,
--   season_name:           text,
--   records_deleted_by_table: { table: count, ... },
--   total_records_deleted: integer,
--   message:               text
-- }
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.delete_season(p_season_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_season_name      text;
  v_deleted          jsonb := '{}'::jsonb;
  v_total            integer := 0;
  v_count            integer;
BEGIN
  -- Verify season exists
  SELECT name INTO v_season_name
    FROM public.seasons
   WHERE id = p_season_id;

  IF v_season_name IS NULL THEN
    RETURN jsonb_build_object(
      'success',   false,
      'message',   format('Season %s not found', p_season_id)
    );
  END IF;

  -- Helper macro: each block catches undefined_table AND undefined_column
  -- so the function works even if schema varies across deployments.

  -- 1. scores (linked via matches.season_id)
  BEGIN
    DELETE FROM public.scores s
     USING public.matches m
     WHERE m.id = s.match_id AND m.season_id = p_season_id;
    GET DIAGNOSTICS v_count = ROW_COUNT;
    v_deleted := v_deleted || jsonb_build_object('scores', v_count);
    v_total := v_total + v_count;
  EXCEPTION WHEN undefined_table OR undefined_column THEN NULL;
  END;

  -- 2. player_matches
  BEGIN
    DELETE FROM public.player_matches pm
     USING public.matches m
     WHERE m.id = pm.match_id AND m.season_id = p_season_id;
    GET DIAGNOSTICS v_count = ROW_COUNT;
    v_deleted := v_deleted || jsonb_build_object('player_matches', v_count);
    v_total := v_total + v_count;
  EXCEPTION WHEN undefined_table OR undefined_column THEN NULL;
  END;

  -- 3. matches
  BEGIN
    DELETE FROM public.matches WHERE season_id = p_season_id;
    GET DIAGNOSTICS v_count = ROW_COUNT;
    v_deleted := v_deleted || jsonb_build_object('matches', v_count);
    v_total := v_total + v_count;
  EXCEPTION WHEN undefined_table OR undefined_column THEN NULL;
  END;

  -- 4. team_players
  BEGIN
    DELETE FROM public.team_players tp
     USING public.teams t
     WHERE t.id = tp.team_id AND t.season_id = p_season_id;
    GET DIAGNOSTICS v_count = ROW_COUNT;
    v_deleted := v_deleted || jsonb_build_object('team_players', v_count);
    v_total := v_total + v_count;
  EXCEPTION WHEN undefined_table OR undefined_column THEN NULL;
  END;

  -- 5. draft_picks
  BEGIN
    DELETE FROM public.draft_picks dp
     USING public.drafts d
     WHERE d.id = dp.draft_id AND d.season_id = p_season_id;
    GET DIAGNOSTICS v_count = ROW_COUNT;
    v_deleted := v_deleted || jsonb_build_object('draft_picks', v_count);
    v_total := v_total + v_count;
  EXCEPTION WHEN undefined_table OR undefined_column THEN NULL;
  END;

  -- 6. drafts
  BEGIN
    DELETE FROM public.drafts WHERE season_id = p_season_id;
    GET DIAGNOSTICS v_count = ROW_COUNT;
    v_deleted := v_deleted || jsonb_build_object('drafts', v_count);
    v_total := v_total + v_count;
  EXCEPTION WHEN undefined_table OR undefined_column THEN NULL;
  END;

  -- 7. team_season_recap
  BEGIN
    DELETE FROM public.team_season_recap WHERE season_id = p_season_id;
    GET DIAGNOSTICS v_count = ROW_COUNT;
    v_deleted := v_deleted || jsonb_build_object('team_season_recap', v_count);
    v_total := v_total + v_count;
  EXCEPTION WHEN undefined_table OR undefined_column THEN NULL;
  END;

  -- 8. player_season_recap
  BEGIN
    DELETE FROM public.player_season_recap WHERE season_id = p_season_id;
    GET DIAGNOSTICS v_count = ROW_COUNT;
    v_deleted := v_deleted || jsonb_build_object('player_season_recap', v_count);
    v_total := v_total + v_count;
  EXCEPTION WHEN undefined_table OR undefined_column THEN NULL;
  END;

  -- 9. player_season_statistics
  BEGIN
    DELETE FROM public.player_season_statistics WHERE season_id = p_season_id;
    GET DIAGNOSTICS v_count = ROW_COUNT;
    v_deleted := v_deleted || jsonb_build_object('player_season_statistics', v_count);
    v_total := v_total + v_count;
  EXCEPTION WHEN undefined_table OR undefined_column THEN NULL;
  END;

  -- 10. player_statistics_base
  BEGIN
    DELETE FROM public.player_statistics_base WHERE season_id = p_season_id;
    GET DIAGNOSTICS v_count = ROW_COUNT;
    v_deleted := v_deleted || jsonb_build_object('player_statistics_base', v_count);
    v_total := v_total + v_count;
  EXCEPTION WHEN undefined_table OR undefined_column THEN NULL;
  END;

  -- 11. season_signups
  BEGIN
    DELETE FROM public.season_signups WHERE season_id = p_season_id;
    GET DIAGNOSTICS v_count = ROW_COUNT;
    v_deleted := v_deleted || jsonb_build_object('season_signups', v_count);
    v_total := v_total + v_count;
  EXCEPTION WHEN undefined_table OR undefined_column THEN NULL;
  END;

  -- 12. player_season_tee_preferences
  BEGIN
    DELETE FROM public.player_season_tee_preferences WHERE season_id = p_season_id;
    GET DIAGNOSTICS v_count = ROW_COUNT;
    v_deleted := v_deleted || jsonb_build_object('player_season_tee_preferences', v_count);
    v_total := v_total + v_count;
  EXCEPTION WHEN undefined_table OR undefined_column THEN NULL;
  END;

  -- 13. tournaments (CASCADE handles sub-tables automatically)
  BEGIN
    DELETE FROM public.tournaments WHERE season_id = p_season_id;
    GET DIAGNOSTICS v_count = ROW_COUNT;
    v_deleted := v_deleted || jsonb_build_object('tournaments', v_count);
    v_total := v_total + v_count;
  EXCEPTION WHEN undefined_table OR undefined_column THEN NULL;
  END;

  -- 14. teams
  BEGIN
    DELETE FROM public.teams WHERE season_id = p_season_id;
    GET DIAGNOSTICS v_count = ROW_COUNT;
    v_deleted := v_deleted || jsonb_build_object('teams', v_count);
    v_total := v_total + v_count;
  EXCEPTION WHEN undefined_table OR undefined_column THEN NULL;
  END;

  -- 15. season itself
  DELETE FROM public.seasons WHERE id = p_season_id;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  v_deleted := v_deleted || jsonb_build_object('seasons', v_count);
  v_total := v_total + v_count;

  RETURN jsonb_build_object(
    'success',                  true,
    'season_id',                p_season_id,
    'season_name',              v_season_name,
    'records_deleted_by_table', v_deleted,
    'total_records_deleted',    v_total,
    'message',                  format('Season "%s" and all related data deleted (%s records).', v_season_name, v_total)
  );

EXCEPTION WHEN others THEN
  RETURN jsonb_build_object(
    'success', false,
    'message', format('Failed to delete season: %s', SQLERRM)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.delete_season(uuid) TO authenticated;
