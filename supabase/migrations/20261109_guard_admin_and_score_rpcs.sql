-- Add permission checks to SECURITY DEFINER RPCs that any logged-in user
-- could previously call:
--   delete_season, admin_delete_and_renumber_week -> admins only
--   update_player_score -> admins, or a player in the same match
-- Function bodies are otherwise unchanged from their original migrations.

CREATE OR REPLACE FUNCTION public.delete_season(p_season_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean;
  v_season_name      text;
  v_deleted          jsonb := '{}'::jsonb;
  v_total            integer := 0;
  v_count            integer;
BEGIN
  -- Admin-only.
  SELECT EXISTS (
    SELECT 1 FROM public.player_auth_mappings pam
     WHERE pam.auth_user_id = auth.uid() AND public.is_admin(pam.player_id)
  ) INTO v_is_admin;
  IF NOT COALESCE(v_is_admin, false) THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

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

CREATE OR REPLACE FUNCTION public.admin_delete_and_renumber_week(
  p_season_id uuid,
  p_week_number integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean;
  v_max_week integer;
  v_season_split_week integer;
  v_new_split_week integer;
  v_deleted_count integer;
  v_renumbered_count integer;
BEGIN
  -- Admin-only.
  SELECT EXISTS (
    SELECT 1 FROM public.player_auth_mappings pam
     WHERE pam.auth_user_id = auth.uid() AND public.is_admin(pam.player_id)
  ) INTO v_is_admin;
  IF NOT COALESCE(v_is_admin, false) THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  -- Get current season config
  SELECT split_week_number INTO v_season_split_week
  FROM public.seasons
  WHERE id = p_season_id;

  -- Get max week number for this season
  SELECT COALESCE(MAX(week_number), 0) INTO v_max_week
  FROM public.matches
  WHERE season_id = p_season_id;

  -- Step 1: Delete all matches for the specified week
  DELETE FROM public.matches
  WHERE season_id = p_season_id
    AND week_number = p_week_number;
  
  GET DIAGNOSTICS v_deleted_count = ROW_COUNT;

  -- Step 2: Renumber subsequent weeks (decrement by 1)
  UPDATE public.matches
  SET week_number = week_number - 1,
      updated_at = now()
  WHERE season_id = p_season_id
    AND week_number > p_week_number;
  
  GET DIAGNOSTICS v_renumbered_count = ROW_COUNT;

  -- Step 3: Update split_week_number if it was affected
  IF v_season_split_week IS NOT NULL THEN
    -- If split_week was the deleted week, move it to the new week 7 (which was week 8)
    IF v_season_split_week = p_week_number THEN
      v_new_split_week := p_week_number; -- Keep same number (now points to what was week 8)
    -- If split_week was after the deleted week, decrement it
    ELSIF v_season_split_week > p_week_number THEN
      v_new_split_week := v_season_split_week - 1;
    ELSE
      v_new_split_week := v_season_split_week;
    END IF;

    -- Update the season's split_week_number
    UPDATE public.seasons
    SET split_week_number = v_new_split_week,
        updated_at = now()
    WHERE id = p_season_id;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'deleted_week', p_week_number,
    'deleted_matches', v_deleted_count,
    'renumbered_matches', v_renumbered_count,
    'old_split_week', v_season_split_week,
    'new_split_week', v_new_split_week,
    'message', format('Deleted week %s and renumbered %s matches. Split week adjusted from %s to %s.',
      p_week_number, v_renumbered_count, 
      COALESCE(v_season_split_week::text, 'NULL'),
      COALESCE(v_new_split_week::text, 'NULL'))
  );

EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object(
    'success', false,
    'error', SQLERRM,
    'deleted_week', p_week_number
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_delete_and_renumber_week(uuid, integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.update_player_score(
  p_player_match_id uuid,
  p_hole_number     int,
  p_score           int,
  p_is_player       boolean
)
RETURNS TABLE (
  id          uuid,
  hole_number int,
  score       int,
  updated_at  timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_column_name text;
  v_sql         text;
  v_allowed     boolean;
BEGIN
  -- Only admins or players in this match may write its scores.
  SELECT EXISTS (
    SELECT 1
      FROM public.player_auth_mappings pam
     WHERE pam.auth_user_id = auth.uid()
       AND (
         public.is_admin(pam.player_id)
         OR EXISTS (
           SELECT 1
             FROM public.player_matches target
             JOIN public.player_matches mine ON mine.match_id = target.match_id
            WHERE target.id = p_player_match_id
              AND pam.player_id IN (mine.player_id, mine.opponent_id)
         )
       )
  ) INTO v_allowed;
  IF NOT COALESCE(v_allowed, false) THEN
    RAISE EXCEPTION 'Not allowed to update scores for this match';
  END IF;

  IF p_hole_number < 1 OR p_hole_number > 9 THEN
    RAISE EXCEPTION 'Invalid hole number: %. Must be between 1 and 9.', p_hole_number;
  END IF;

  IF p_is_player THEN
    v_column_name := 'p_hole' || p_hole_number;
  ELSE
    v_column_name := 'o_hole' || p_hole_number;
  END IF;

  v_sql := format(
    'INSERT INTO scores (id, %I, updated_at) VALUES ($1, $2, NOW())
     ON CONFLICT (id) DO UPDATE SET %I = EXCLUDED.%I, updated_at = NOW()',
    v_column_name, v_column_name, v_column_name
  );

  EXECUTE v_sql USING p_player_match_id, p_score;

  RETURN QUERY
    SELECT p_player_match_id, p_hole_number, p_score, NOW()::timestamptz;
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_player_score(uuid, int, int, boolean) TO authenticated;
