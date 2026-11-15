-- Add best_3_of_4_net to the tournaments_scoring_type_check constraint
-- The existing constraint has an explicit allowlist; we drop and recreate it.

ALTER TABLE public.tournaments
  DROP CONSTRAINT IF EXISTS tournaments_scoring_type_check;

ALTER TABLE public.tournaments
  ADD CONSTRAINT tournaments_scoring_type_check CHECK (
    scoring_type IN (
      'net',
      'gross',
      'best_ball_2',
      'best_ball_4',
      'scramble_2',
      'scramble_4',
      'scramble_6',
      'step_away_scramble',
      'stableford_2',
      'stableford_4',
      'best_3_of_4_net'
    )
  );
