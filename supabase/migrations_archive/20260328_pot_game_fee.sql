-- Add pot game fee and gross exclusion count to seasons
-- Fee is fixed per season but can change between seasons by board vote.
-- gross_exclude controls how many low-gross place winners are excluded from the net competition.

ALTER TABLE public.seasons
  ADD COLUMN IF NOT EXISTS pot_game_fee numeric(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS pot_game_gross_exclude integer NOT NULL DEFAULT 1;

COMMENT ON COLUMN public.seasons.pot_game_fee IS 'Entry fee for the pot/side games per player for this season';
COMMENT ON COLUMN public.seasons.pot_game_gross_exclude IS 'Number of low gross place winners excluded from the net competition payout';
