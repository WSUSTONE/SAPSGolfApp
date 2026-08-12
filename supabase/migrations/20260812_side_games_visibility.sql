-- =============================================================================
-- Side game visibility — adds a `visible_to_players` flag to both skins games
-- and random draw games so admins can prepare results and publish them when
-- ready. Non-admin users only see games where the flag is true.
-- =============================================================================
DROP FUNCTION get_skins_games(uuid);
DROP FUNCTION get_random_draw_games(uuid);

-- ── 1. Add column to skins games ──────────────────────────────────────────────
ALTER TABLE public.tournament_skins_games
  ADD COLUMN IF NOT EXISTS visible_to_players boolean NOT NULL DEFAULT false;

-- ── 2. Add column to random draw games ────────────────────────────────────────
ALTER TABLE public.tournament_random_draw_games
  ADD COLUMN IF NOT EXISTS visible_to_players boolean NOT NULL DEFAULT false;

-- ── 3. Admin toggle: skins ────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.admin_set_skins_game_visibility(
  p_game_id uuid,
  p_visible boolean
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public._skins_require_admin();
  UPDATE public.tournament_skins_games
     SET visible_to_players = p_visible, updated_at = now()
   WHERE id = p_game_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_set_skins_game_visibility(uuid, boolean) TO authenticated;

-- ── 4. Admin toggle: random draw ──────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.admin_set_random_draw_game_visibility(
  p_game_id uuid,
  p_visible boolean
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public._skins_require_admin();
  UPDATE public.tournament_random_draw_games
     SET visible_to_players = p_visible, updated_at = now()
   WHERE id = p_game_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_set_random_draw_game_visibility(uuid, boolean) TO authenticated;

-- ── 5. Update get_skins_games to filter for non-admins ────────────────────────
CREATE OR REPLACE FUNCTION public.get_skins_games(p_round_id uuid)
RETURNS TABLE (
  id                 uuid,
  name               text,
  player_ids         uuid[],
  visible_to_players boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT g.id, g.name,
         COALESCE(ARRAY(
           SELECT gp.player_id FROM public.tournament_skins_game_players gp WHERE gp.game_id = g.id
         ), ARRAY[]::uuid[]) AS player_ids,
         g.visible_to_players
  FROM public.tournament_skins_games g
  WHERE g.round_id = p_round_id
    AND (
      g.visible_to_players = true
      OR EXISTS (
        SELECT 1 FROM public.player_auth_mappings pam
          JOIN public.admins a ON a.player_id = pam.player_id
         WHERE pam.auth_user_id = auth.uid()
      )
    )
  ORDER BY g.created_at;
$$;

-- ── 6. Update get_random_draw_games to filter for non-admins ──────────────────
CREATE OR REPLACE FUNCTION public.get_random_draw_games(p_round_id uuid)
RETURNS TABLE (
  id                 uuid,
  name               text,
  team_size          smallint,
  scoring_mode       text,
  best_of_count      smallint,
  created_at         timestamptz,
  visible_to_players boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT g.id, g.name, g.team_size, g.scoring_mode, g.best_of_count, g.created_at,
         g.visible_to_players
  FROM public.tournament_random_draw_games g
  WHERE g.round_id = p_round_id
    AND (
      g.visible_to_players = true
      OR EXISTS (
        SELECT 1 FROM public.player_auth_mappings pam
          JOIN public.admins a ON a.player_id = pam.player_id
         WHERE pam.auth_user_id = auth.uid()
      )
    )
  ORDER BY g.created_at;
$$;
