ALTER TABLE public.tournament_rounds
  ADD COLUMN IF NOT EXISTS name text;
