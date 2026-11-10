-- =============================================================================
-- Performance fix for resolve_player_round_tee() (see
-- 20260812_round_scoped_tee_assignment.sql).
--
-- Root cause: that function is called once PER PLAYER inside every
-- leaderboard/scorecard RPC (get_round_field_scores, get_playing_group_scorecard,
-- get_team_live_scorecard, get_team_scorecard_b3o4, get_b3o4_leaderboard,
-- get_best_ball_leaderboard, submit_playing_group) and runs up to 5 sequential
-- lookups per call:
--   1. tournament_round_player_tees WHERE round_id, player_id
--   2. tournament_players WHERE tournament_id, player_id
--   3. tees WHERE id = ...                      (PK, already indexed)
--   4. tees WHERE course_id = ... AND name = ... (tee-color preference match)
--   5. tournament_round_tees WHERE round_id
--   6. tees WHERE course_id
-- Foreign key columns are NOT automatically indexed by Postgres, so for a
-- tournament with N players this is up to 5N sequential scans per page load —
-- an N+1 introduced by that migration. This is very likely the ~10s load time
-- reported on TournamentScores.tsx after the fix landed.
--
-- Fix: add covering indexes for every column resolve_player_round_tee filters
-- on. Non-destructive, additive only.
-- =============================================================================

CREATE INDEX IF NOT EXISTS idx_tees_course_id
  ON public.tees (course_id);

-- Speeds up step 3 (name match) once step-4's course_id filter narrows rows.
CREATE INDEX IF NOT EXISTS idx_tees_course_id_name
  ON public.tees (course_id, name);

CREATE INDEX IF NOT EXISTS idx_tournament_players_tournament_player
  ON public.tournament_players (tournament_id, player_id);

CREATE INDEX IF NOT EXISTS idx_tournament_round_tees_round_id
  ON public.tournament_round_tees (round_id);

-- tournament_round_player_tees already has a UNIQUE (round_id, player_id)
-- constraint from the prior migration, which Postgres backs with an index —
-- no additional index needed there.
