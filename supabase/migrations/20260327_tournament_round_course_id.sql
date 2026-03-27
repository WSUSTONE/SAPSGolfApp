-- Add course_id column to tournament_rounds so each round can reference its course.
-- The admin_upsert_tournament_round RPC already handles this column conditionally;
-- once the column exists, it will start saving it.

ALTER TABLE public.tournament_rounds
  ADD COLUMN IF NOT EXISTS course_id uuid REFERENCES public.courses(id) ON DELETE SET NULL;
