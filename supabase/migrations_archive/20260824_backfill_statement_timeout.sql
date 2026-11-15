-- =============================================================================
-- Fix: admin_backfill_player_index_history times out on seasons with many
-- players × weeks because it loops O(players × weeks) calling the full
-- compute_player_combined_index_as_of pipeline per iteration. The expanded-
-- copies tournament differentials logic (20260824_fix_tournament_index_as_of)
-- is slightly heavier per call, pushing it past Supabase's default
-- statement_timeout.
--
-- Solution: set a generous statement_timeout on the function itself so the
-- backfill can complete. This only affects this one function — other queries
-- retain the default timeout.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.admin_backfill_player_index_history(
  p_season_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET statement_timeout = '600s'
AS $$
DECLARE
  v_is_admin  boolean;
  v_player    RECORD;
  v_week      RECORD;
  v_value     numeric;
  v_written   integer := 0;
  v_skipped   integer := 0;
  v_players   integer := 0;
  v_weeks     integer := 0;
BEGIN
  SELECT EXISTS (
    SELECT 1
      FROM public.player_auth_mappings pam
     WHERE pam.auth_user_id = auth.uid()
       AND public.is_admin(pam.player_id)
  ) INTO v_is_admin;

  IF NOT COALESCE(v_is_admin, false) THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  SELECT COUNT(DISTINCT pss.player_id) INTO v_players
    FROM public.player_season_statistics pss
   WHERE pss.season_id = p_season_id;

  SELECT COUNT(DISTINCT m.week_number) INTO v_weeks
    FROM public.matches m
   WHERE m.season_id = p_season_id;

  FOR v_player IN
    SELECT DISTINCT pss.player_id
      FROM public.player_season_statistics pss
     WHERE pss.season_id = p_season_id
  LOOP
    FOR v_week IN
      SELECT m.week_number AS week_number, MAX(m.date) AS week_date
        FROM public.matches m
       WHERE m.season_id = p_season_id
       GROUP BY m.week_number
       ORDER BY m.week_number
    LOOP
      v_value := public.compute_player_combined_index_as_of(v_player.player_id, p_season_id, v_week.week_date);

      IF v_value IS NULL THEN
        v_skipped := v_skipped + 1;
      ELSE
        INSERT INTO public.player_index_history (player_id, season_id, week_number, index_value, source)
        VALUES (v_player.player_id, p_season_id, v_week.week_number, v_value, 'admin_backfill')
        ON CONFLICT (player_id, season_id, week_number) DO UPDATE
          SET index_value = EXCLUDED.index_value,
              recorded_at = now();
        v_written := v_written + 1;
      END IF;
    END LOOP;
  END LOOP;

  RETURN jsonb_build_object(
    'success',             true,
    'players',             v_players,
    'weeks',               v_weeks,
    'rows_written',        v_written,
    'rows_skipped_no_data', v_skipped
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_backfill_player_index_history(uuid) TO authenticated;
