-- Season-end index snapshots (#191).
-- Indexes run continuously across seasons. When a season is finalized, each of its
-- players gets one fixed player_index_history row (source = 'season_end') with
-- their index as of the season's close date. Season-end rows are never updated;
-- re-running skips players who already have one.

-- Close date = the later of the season's end_date and its last tournament's
-- end_date (every tournament belongs to a season, e.g. Year End after end_date).
CREATE OR REPLACE FUNCTION public.season_close_date(p_season_id uuid)
RETURNS date
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT GREATEST(
    s.end_date,
    (SELECT max(t.end_date) FROM public.tournaments t WHERE t.season_id = s.id)
  )
  FROM public.seasons s
  WHERE s.id = p_season_id;
$$;

CREATE OR REPLACE FUNCTION public.snapshot_season_end_indexes(p_season_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET statement_timeout = '600s'
AS $$
DECLARE
  v_close date;
  v_count integer;
BEGIN
  IF NOT public.is_app_admin() THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = 'insufficient_privilege';
  END IF;

  v_close := public.season_close_date(p_season_id);
  IF v_close IS NULL THEN
    RAISE EXCEPTION 'Season % not found or has no end date', p_season_id;
  END IF;

  -- Players in the season recap. A player with no counted rounds keeps their
  -- current (manual) index.
  INSERT INTO public.player_index_history (player_id, season_id, index_value, recorded_at, source, week_number)
  SELECT r.player_id,
         p_season_id,
         COALESCE(public.compute_player_combined_index_as_of(r.player_id, p_season_id, v_close), p.index),
         v_close::timestamptz,
         'season_end',
         0  -- weekly rows are (player, season, week >= 1); week 0 is the season-end row
    FROM public.player_season_recap r
    JOIN public.players p ON p.id = r.player_id
   WHERE r.season_id = p_season_id
     AND COALESCE(public.compute_player_combined_index_as_of(r.player_id, p_season_id, v_close), p.index) IS NOT NULL
     AND NOT EXISTS (
       SELECT 1 FROM public.player_index_history h
        WHERE h.player_id = r.player_id AND h.season_id = p_season_id AND h.source = 'season_end'
     );
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.season_close_date(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.snapshot_season_end_indexes(uuid) TO authenticated;

-- Season finalize now records the season-end snapshot after the recap.
CREATE OR REPLACE FUNCTION public.finalize_season_complete(p_season_id uuid, p_overwrite boolean DEFAULT true)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET statement_timeout = '600s'
AS $$
DECLARE
  v_is_admin  boolean;
  v_players   integer;
  v_teams     integer;
  v_snapshots integer;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.player_auth_mappings pam
     WHERE pam.auth_user_id = auth.uid() AND public.is_admin(pam.player_id)
  ) INTO v_is_admin;
  IF NOT COALESCE(v_is_admin, false) THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.seasons WHERE id = p_season_id) THEN
    RAISE EXCEPTION 'Season % not found', p_season_id;
  END IF;

  -- 1. Recompute every active player's combined index so players.index — and the
  --    index_change_leaderboard view the recap reads — are current. Same
  --    transaction, so step 2 sees these fresh values.
  PERFORM public.update_all_player_indexes();

  -- 2. Snapshot player + team recaps (also computes ranks + index_performance_ratio).
  PERFORM public.finalize_season_recap(p_season_id, p_overwrite);

  -- 3. Fixed season-end index per player, as of the season's close date (#191),
  --    and the recap shows that same value as the season's ending index.
  v_snapshots := public.snapshot_season_end_indexes(p_season_id);
  UPDATE public.player_season_recap r
     SET ending_index = h.index_value
    FROM public.player_index_history h
   WHERE r.season_id = p_season_id
     AND h.season_id = p_season_id
     AND h.player_id = r.player_id
     AND h.source = 'season_end';

  -- 4. Record that (and when) the season was finalized.
  UPDATE public.seasons SET finalized_at = now() WHERE id = p_season_id;

  SELECT COUNT(*) INTO v_players FROM public.player_season_recap WHERE season_id = p_season_id;
  SELECT COUNT(*) INTO v_teams   FROM public.team_season_recap   WHERE season_id = p_season_id;

  RETURN jsonb_build_object(
    'success',            true,
    'players',            v_players,
    'teams',              v_teams,
    'season_end_indexes', v_snapshots,
    'finalized_at',       now()
  );
END;
$$;
