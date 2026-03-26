-- =============================================================================
-- tournament_round_teams: tracks which teams are assigned to each round.
-- If no rows exist for a round, all tournament teams are assumed to be playing.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.tournament_round_teams (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  round_id   uuid        NOT NULL REFERENCES public.tournament_rounds(id) ON DELETE CASCADE,
  team_id    uuid        NOT NULL REFERENCES public.tournament_teams(id)  ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (round_id, team_id)
);

ALTER TABLE public.tournament_round_teams ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read access for tournament_round_teams" ON public.tournament_round_teams;
DROP POLICY IF EXISTS "Admin write access for tournament_round_teams" ON public.tournament_round_teams;

CREATE POLICY "Public read access for tournament_round_teams"
  ON public.tournament_round_teams FOR SELECT
  USING (true);

CREATE POLICY "Admin write access for tournament_round_teams"
  ON public.tournament_round_teams FOR ALL
  USING (
    EXISTS (
      SELECT 1
        FROM public.player_auth_mappings pam
        JOIN public.admins a ON a.player_id = pam.player_id
       WHERE pam.auth_user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
        FROM public.player_auth_mappings pam
        JOIN public.admins a ON a.player_id = pam.player_id
       WHERE pam.auth_user_id = auth.uid()
    )
  );
