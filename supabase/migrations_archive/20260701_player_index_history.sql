-- Create player_index_history table to track handicap index changes over time per season
-- This enables analysis of player index trends and seasonal comparisons

CREATE TABLE IF NOT EXISTS public.player_index_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  season_id uuid NOT NULL REFERENCES public.seasons(id) ON DELETE CASCADE,
  index_value numeric NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT NOW(),
  source text DEFAULT 'manual' -- 'season_start', 'player_join', 'manual', etc.
);

-- Unique constraint: one starting index per player per season
CREATE UNIQUE INDEX IF NOT EXISTS idx_player_index_history_player_season 
ON public.player_index_history(player_id, season_id);

-- Index for efficient queries by player
CREATE INDEX IF NOT EXISTS idx_player_index_history_player_id ON public.player_index_history(player_id);
CREATE INDEX IF NOT EXISTS idx_player_index_history_season_id ON public.player_index_history(season_id);
CREATE INDEX IF NOT EXISTS idx_player_index_history_recorded_at ON public.player_index_history(recorded_at DESC);

-- Enable RLS
ALTER TABLE public.player_index_history ENABLE ROW LEVEL SECURITY;

-- Policy: Authenticated users can read index history
DROP POLICY IF EXISTS "Authenticated users can read index history" ON public.player_index_history;
CREATE POLICY "Authenticated users can read index history"
ON public.player_index_history FOR SELECT
TO authenticated
USING (true);

-- Policy: Admins can insert index history records
-- (INSERT policies only accept WITH CHECK, not USING -- USING here caused
-- "only WITH CHECK expression allowed for INSERT". Also fixed: the previous
-- condition only checked "is this auth user linked to ANY player", which is
-- true for every ordinary player, not just admins -- it did not actually
-- gate on admin status despite the policy name. Now resolves auth.uid() to
-- a player_id via player_auth_mappings and checks public.is_admin() on it,
-- matching the pattern used by every other admin-gated RPC in this codebase.)
DROP POLICY IF EXISTS "Admins can insert index history" ON public.player_index_history;
CREATE POLICY "Admins can insert index history"
ON public.player_index_history FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.player_auth_mappings pam
     WHERE pam.auth_user_id = auth.uid()
       AND public.is_admin(pam.player_id)
  )
);

-- Policy: Admins can update index history records
DROP POLICY IF EXISTS "Admins can update index history" ON public.player_index_history;
CREATE POLICY "Admins can update index history"
ON public.player_index_history FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.player_auth_mappings pam
     WHERE pam.auth_user_id = auth.uid()
       AND public.is_admin(pam.player_id)
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.player_auth_mappings pam
     WHERE pam.auth_user_id = auth.uid()
       AND public.is_admin(pam.player_id)
  )
);

-- Policy: Admins can delete index history records
DROP POLICY IF EXISTS "Admins can delete index history" ON public.player_index_history;
CREATE POLICY "Admins can delete index history"
ON public.player_index_history FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.player_auth_mappings pam
     WHERE pam.auth_user_id = auth.uid()
       AND public.is_admin(pam.player_id)
  )
);

-- Comment to document the table
COMMENT ON TABLE public.player_index_history IS 'Tracks historical handicap index values for players per season';
COMMENT ON COLUMN public.player_index_history.source IS 'Source of the index record: season_start, player_join, manual, etc.';

-- RPC: Record starting index for a player in a season
-- Called when season starts or when a player joins a season
CREATE OR REPLACE FUNCTION public.record_player_starting_index(
  p_player_id uuid,
  p_season_id uuid,
  p_source text DEFAULT 'season_start'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean;
BEGIN
  -- SECURITY DEFINER bypasses the table's RLS policies (the definer role
  -- typically has BYPASSRLS in Supabase), so this function must gate on
  -- admin status itself -- without this check, any authenticated player
  -- could call this RPC directly to write/overwrite index history for any
  -- other player_id/season_id.
  SELECT EXISTS (
    SELECT 1
      FROM public.player_auth_mappings pam
     WHERE pam.auth_user_id = auth.uid()
       AND public.is_admin(pam.player_id)
  ) INTO v_is_admin;

  IF NOT COALESCE(v_is_admin, false) THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  INSERT INTO public.player_index_history (player_id, season_id, index_value, source)
  VALUES (p_player_id, p_season_id, (SELECT index FROM public.players WHERE id = p_player_id), p_source)
  ON CONFLICT (player_id, season_id) DO NOTHING;
END;
$$;

-- Grant execute on the RPC
GRANT EXECUTE ON FUNCTION public.record_player_starting_index(uuid, uuid, text) TO authenticated;

-- View: Index change leaderboard for a season
-- Shows percent change from starting index to current index
CREATE OR REPLACE VIEW public.index_change_leaderboard AS
SELECT
  pih.player_id,
  pih.season_id,
  pih.index_value AS starting_index,
  p.index AS current_index,
  CASE
    WHEN pih.index_value = 0 THEN NULL
    ELSE ROUND(((p.index - pih.index_value) / pih.index_value * 100), 2)
  END AS percent_change,
  CASE
    WHEN p.index < pih.index_value THEN 'improved'
    WHEN p.index > pih.index_value THEN 'increased'
    ELSE 'unchanged'
  END AS trend,
  p.name AS player_name,
  s.name AS season_name
FROM public.player_index_history pih
JOIN public.players p ON pih.player_id = p.id
JOIN public.seasons s ON pih.season_id = s.id;

COMMENT ON VIEW public.index_change_leaderboard IS 'Leaderboard showing index percent change from season start to current index';
