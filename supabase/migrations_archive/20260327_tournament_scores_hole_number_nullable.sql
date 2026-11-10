-- The original tournament_scores table stored one row per hole (hole_number NOT NULL).
-- The scramble_6 team scorecard stores one summary row per team per round,
-- where hole_number is NULL and scores are in the hole_scores jsonb column.
-- Make hole_number nullable to support both formats.

ALTER TABLE public.tournament_scores
  ALTER COLUMN hole_number DROP NOT NULL;
