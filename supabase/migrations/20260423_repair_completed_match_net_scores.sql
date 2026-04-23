-- =============================================================================
-- Repair net_score / opponent_net_score on completed player_matches where the
-- stored handicap was updated after the match was completed (via a post-
-- completion recalc), causing the displayed net to diverge from stored points.
--
-- The stored player_handicap / opponent_handicap are the authoritative snapshot
-- (locked going forward by 20260423_lock_handicaps_on_completed_matches.sql).
-- This migration makes net_score consistent with those snapshots.
--
-- Points (player_matches.points / opponent_points) are NOT changed here because
-- the per-hole scoring algorithm is client-side. Use the diagnostic query at the
-- bottom to identify matches whose stored points no longer match their stored
-- HCPs — those matches should be reopened and re-confirmed by an admin.
-- =============================================================================


-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Fix net scores: net = gross - stored_handicap
--    Only updates rows where the value actually differs (safe to re-run).
-- ─────────────────────────────────────────────────────────────────────────────
UPDATE public.player_matches
SET
  net_score          = gross_score          - player_handicap,
  opponent_net_score = opponent_gross_score - opponent_handicap,
  updated_at         = NOW()
WHERE status = 'completed'
  AND gross_score          IS NOT NULL AND gross_score          > 0
  AND opponent_gross_score IS NOT NULL AND opponent_gross_score > 0
  AND player_handicap      IS NOT NULL
  AND opponent_handicap    IS NOT NULL
  AND (
    net_score          IS DISTINCT FROM (gross_score          - player_handicap)
    OR
    opponent_net_score IS DISTINCT FROM (opponent_gross_score - opponent_handicap)
  );


-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Diagnostic: list completed matches whose stored points are suspicious.
--
--    A match is flagged when the stored points total is NOT 9 or 12.
--    SAPS scoring always produces exactly 12 total (9 hole pts + 3 bonus pts)
--    or 9 (if both players have 0 gross, i.e. absent matches excluded).
--    If points + opponent_points <> 12, the scoring ran with wrong inputs.
--
--    Run this SELECT after applying the migration to see what still needs
--    manual attention (reopen + admin confirm).
-- ─────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  v_count integer;
BEGIN
  SELECT COUNT(*) INTO v_count
  FROM public.player_matches pm
  JOIN public.matches m ON m.id = pm.match_id
  WHERE pm.status = 'completed'
    AND pm.gross_score   > 0
    AND pm.points        IS NOT NULL
    AND pm.opponent_points IS NOT NULL
    AND (pm.points + pm.opponent_points) NOT IN (9, 12);

  IF v_count > 0 THEN
    RAISE NOTICE
      '% completed player_match row(s) have points totals other than 9 or 12 — '
      'these may need to be reopened and re-confirmed by an admin. '
      'Run the diagnostic SELECT below to see which ones.',
      v_count;
  ELSE
    RAISE NOTICE 'All completed match point totals look correct (9 or 12).';
  END IF;
END;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Diagnostic SELECT (run manually in Supabase SQL editor to see flagged rows):
--
-- SELECT
--   m.week_number,
--   p1.name  AS player,
--   pm.player_handicap   AS p_hcp,
--   pm.gross_score       AS p_gross,
--   pm.net_score         AS p_net,
--   pm.points            AS p_pts,
--   p2.name  AS opponent,
--   pm.opponent_handicap AS o_hcp,
--   pm.opponent_gross_score AS o_gross,
--   pm.opponent_net_score   AS o_net,
--   pm.opponent_points      AS o_pts,
--   (pm.points + pm.opponent_points) AS total_pts
-- FROM public.player_matches pm
-- JOIN public.matches m  ON m.id  = pm.match_id
-- JOIN public.players p1 ON p1.id = pm.player_id
-- JOIN public.players p2 ON p2.id = pm.opponent_id
-- WHERE pm.status = 'completed'
--   AND pm.gross_score > 0
--   AND pm.points IS NOT NULL
--   AND (pm.points + pm.opponent_points) NOT IN (9, 12)
-- ORDER BY m.week_number, p1.name;
-- ─────────────────────────────────────────────────────────────────────────────
