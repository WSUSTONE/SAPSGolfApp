-- Drop NOT NULL from original per-hole columns so summary rows (scramble_6 team scores)
-- can be inserted without hole_number or score values.
-- Per-hole rows still have these values; summary rows leave them NULL.

ALTER TABLE public.tournament_scores
  ALTER COLUMN score        DROP NOT NULL,
  ALTER COLUMN hole_number  DROP NOT NULL;
