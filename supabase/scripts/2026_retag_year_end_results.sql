-- One-off: 2026 Year End results were tagged with the 2027 season (the
-- tournament's season at scoring time). Re-tag them to 2026 and refresh the
-- 2026 player recaps so their tournament stats include Year End.
-- Run after 2026_archive_tournaments.sql (restore point).
-- The recap refresh requires an admin caller, so the block runs as the
-- league admin's auth user. Dry-run result: 264 rows re-tagged; only tournament
-- fields change, for the 46 Year End players.

DO $$
DECLARE
  v_2026 uuid := (SELECT id FROM public.seasons WHERE name = '2026');
  v_retagged int;
BEGIN
  PERFORM set_config('request.jwt.claims', '{"sub":"11da65b4-c968-4aca-9f03-612a00956c51","role":"authenticated"}', true);
  PERFORM set_config('request.jwt.claim.sub', '11da65b4-c968-4aca-9f03-612a00956c51', true);

  UPDATE public.tournament_round_results rr
     SET season_id = v_2026
    FROM public.tournaments t
   WHERE t.id = rr.tournament_id
     AND t.season_id = v_2026
     AND rr.season_id <> v_2026;
  GET DIAGNOSTICS v_retagged = ROW_COUNT;

  IF v_retagged <> 264 THEN
    RAISE EXCEPTION 'Expected 264 rows to re-tag, found %; aborting', v_retagged;
  END IF;

  PERFORM public.refresh_player_season_recap(v_2026);
END $$;

-- Verification
SELECT
  (SELECT count(*) FROM public.tournament_round_results rr
     JOIN public.tournaments t ON t.id = rr.tournament_id
    WHERE rr.season_id <> t.season_id) AS mismatched_results,
  (SELECT count(*) FROM public.player_season_recap r
     JOIN public.seasons s ON s.id = r.season_id
    WHERE s.name = '2026') AS recaps_2026,
  (SELECT count(*) FROM public.player_season_recap r
     JOIN public.seasons s ON s.id = r.season_id
    WHERE s.name = '2026'
      AND r.player_id IN (
        SELECT DISTINCT ts.player_id FROM public.tournament_scores ts
          JOIN public.tournaments t ON t.id = ts.tournament_id
         WHERE t.name LIKE '2026 Year End%' AND ts.gross_score IS NOT NULL)
      AND r.tournament_rounds_played > 0) AS year_end_players_with_rounds;
