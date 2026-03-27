-- The original tournament_scores table stores one row per hole (hole_number, score).
-- The scramble_6 / team scorecard feature needs a summary row per player/team per round
-- with gross_score, net_score, hole_scores (jsonb), dnf, and team_id.
-- Add those columns with IF NOT EXISTS so this is idempotent.

ALTER TABLE public.tournament_scores
  ADD COLUMN IF NOT EXISTS tournament_id uuid    REFERENCES public.tournaments(id)       ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS gross_score   integer,
  ADD COLUMN IF NOT EXISTS net_score     integer,
  ADD COLUMN IF NOT EXISTS hole_scores   jsonb   NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS dnf           boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS team_id       uuid    REFERENCES public.tournament_teams(id) ON DELETE SET NULL;
