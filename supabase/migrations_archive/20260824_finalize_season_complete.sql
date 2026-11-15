-- =============================================================================
-- finalize_season_complete — one-click, correctly-ordered season finalization.
--
-- The Finalize button previously ran only finalize_season_recap, which freezes
-- each player's ending index from index_change_leaderboard → players.index. If
-- the admin hadn't just run "Recompute all indexes" separately, the recap froze
-- a STALE ending index. This wraps the whole thing in the right order and in a
-- single transaction, so the recap always reads freshly-recomputed indexes:
--
--   1. update_all_player_indexes()      → players.index current (recap source)
--   2. finalize_season_recap()          → player_season_recap + team_season_recap
--                                          (+ ranks + index_performance_ratio)
--   3. stamp seasons.finalized_at
--
-- (player_season_statistics is intentionally NOT refreshed — it's read nowhere
-- in the app. Match handicaps are intentionally NOT re-settled — that would
-- retroactively change historical match results.)
-- =============================================================================

ALTER TABLE public.seasons
  ADD COLUMN IF NOT EXISTS finalized_at timestamptz;

CREATE OR REPLACE FUNCTION public.finalize_season_complete(
  p_season_id uuid,
  p_overwrite boolean DEFAULT true
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET statement_timeout = '600s'   -- covers the all-player index recompute + recap
AS $$
DECLARE
  v_is_admin boolean;
  v_players  integer;
  v_teams    integer;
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

  -- 3. Record that (and when) the season was finalized.
  UPDATE public.seasons SET finalized_at = now() WHERE id = p_season_id;

  SELECT COUNT(*) INTO v_players FROM public.player_season_recap WHERE season_id = p_season_id;
  SELECT COUNT(*) INTO v_teams   FROM public.team_season_recap   WHERE season_id = p_season_id;

  RETURN jsonb_build_object(
    'success',      true,
    'players',      v_players,
    'teams',        v_teams,
    'finalized_at', now()
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.finalize_season_complete(uuid, boolean) TO authenticated;
