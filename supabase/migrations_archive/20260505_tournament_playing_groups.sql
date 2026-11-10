-- Create tournament_playing_groups and tournament_playing_group_players tables
-- Used by Best 3 of 4 Best Ball format — separates "who plays together" from "team scoring unit"

CREATE TABLE public.tournament_playing_groups (
  id              uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  tournament_id   uuid NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  round_id        uuid NOT NULL REFERENCES public.tournament_rounds(id) ON DELETE CASCADE,
  tee_time        time,
  starting_hole   integer NOT NULL DEFAULT 1,
  is_submitted    boolean NOT NULL DEFAULT false,
  submitted_at    timestamptz,
  submitted_by    uuid REFERENCES public.players(id),
  created_at      timestamptz DEFAULT now()
);

CREATE TABLE public.tournament_playing_group_players (
  id          uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  group_id    uuid NOT NULL REFERENCES public.tournament_playing_groups(id) ON DELETE CASCADE,
  player_id   uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  team_id     uuid REFERENCES public.tournament_teams(id),
  -- Denormalized from the parent group for simple uniqueness enforcement
  round_id    uuid NOT NULL REFERENCES public.tournament_rounds(id) ON DELETE CASCADE,
  UNIQUE(group_id, player_id),
  -- One group per player per round
  UNIQUE(round_id, player_id)
);

-- RLS: all authenticated users can read; writes go through SECURITY DEFINER RPCs
ALTER TABLE public.tournament_playing_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_playing_group_players ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view playing groups"
  ON public.tournament_playing_groups FOR SELECT
  TO authenticated USING (true);

CREATE POLICY "Authenticated users can view playing group players"
  ON public.tournament_playing_group_players FOR SELECT
  TO authenticated USING (true);
