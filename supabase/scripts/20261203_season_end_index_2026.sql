-- Backfill the 2026 season-end index snapshot (#191): one fixed
-- player_index_history row per 2026 player (source 'season_end'), as of the
-- season close date 2026-08-15 (Year End), not end_date 2026-08-10.
-- Safe to re-run: players who already have a 2026 season_end row are skipped.
-- Does NOT change player_season_recap.ending_index (see the check at the end).
-- Run as an admin (claims below) because the function is admin-only.

BEGIN;

SELECT set_config('request.jwt.claims', '{"sub":"11da65b4-c968-4aca-9f03-612a00956c51","role":"authenticated"}', true);
SELECT set_config('request.jwt.claim.sub', '11da65b4-c968-4aca-9f03-612a00956c51', true);

SELECT public.season_close_date(id) AS close_date,
       public.snapshot_season_end_indexes(id) AS snapshots_written
  FROM public.seasons WHERE name = '2026';

-- Recaps whose ending_index differs from the new snapshot (for review).
SELECT p.name, r.ending_index AS recap_ending_index, h.index_value AS season_end_index
  FROM public.player_season_recap r
  JOIN public.seasons s ON s.id = r.season_id AND s.name = '2026'
  JOIN public.player_index_history h ON h.player_id = r.player_id AND h.season_id = s.id AND h.source = 'season_end'
  JOIN public.players p ON p.id = r.player_id
 WHERE abs(r.ending_index - h.index_value) >= 0.05
 ORDER BY p.name;

COMMIT;
