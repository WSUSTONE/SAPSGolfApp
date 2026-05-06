-- Add playing_group_id and is_submitted to tournament_scores
-- playing_group_id links a score row to the physical playing group that produced it
-- is_submitted mirrors the group's submission state for efficient filtering

ALTER TABLE public.tournament_scores
  ADD COLUMN IF NOT EXISTS playing_group_id uuid REFERENCES public.tournament_playing_groups(id),
  ADD COLUMN IF NOT EXISTS is_submitted boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS tournament_scores_playing_group_id_idx
  ON public.tournament_scores (playing_group_id);
