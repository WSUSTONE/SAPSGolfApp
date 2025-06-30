ALTER TABLE public.players
ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT true;

COMMENT ON COLUMN public.players.is_active IS 'Whether the player is currently active in the league.';
