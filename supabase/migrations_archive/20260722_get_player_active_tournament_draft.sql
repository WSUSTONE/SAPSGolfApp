-- =============================================================================
-- get_player_active_tournament_draft: dashboard data source for the tournament
-- draft card. Mirrors the league draft's getActiveSeasonDraft so both dashboards
-- can surface a live/upcoming draft the player is in with the same card.
--
-- Returns the most relevant tournament draft (active before setup, newest first)
-- for a tournament the caller signed up for, normalized to what DraftCard needs:
-- participation + whether it's the caller's turn to pick.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.get_player_active_tournament_draft()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_pid    uuid;
  v_result jsonb;
BEGIN
  SELECT player_id INTO v_pid
    FROM public.player_auth_mappings
   WHERE auth_user_id = auth.uid()
   LIMIT 1;
  IF v_pid IS NULL THEN
    RETURN jsonb_build_object('exists', false);
  END IF;

  SELECT jsonb_build_object(
           'exists', true,
           'draft_id', d.id,
           'tournament_id', d.tournament_id,
           'tournament_name', t.name,
           'status', d.status,
           'team_count', d.team_count,
           'current_pick_number', d.current_pick_number,
           'player_in_draft', EXISTS (
             SELECT 1 FROM public.tournament_draft_players dp
              WHERE dp.draft_id = d.id AND dp.player_id = v_pid
           ),
           'is_players_turn', (
             d.status = 'active' AND EXISTS (
               SELECT 1
                 FROM public.tournament_draft_picks pk
                 JOIN public.tournament_draft_players cap
                   ON cap.draft_id = d.id AND cap.team_id = pk.team_id AND cap.bucket = 'captain'
                WHERE pk.draft_id = d.id
                  AND pk.pick_number = d.current_pick_number
                  AND cap.player_id = v_pid
             )
           )
         )
    INTO v_result
    FROM public.tournament_drafts d
    JOIN public.tournaments t ON t.id = d.tournament_id
   WHERE d.status IN ('setup', 'active')
     AND EXISTS (
       SELECT 1 FROM public.tournament_signups s
        WHERE s.tournament_id = d.tournament_id
          AND s.player_id = v_pid
          AND s.withdrawn_at IS NULL
     )
   ORDER BY (d.status = 'active') DESC, d.created_at DESC
   LIMIT 1;

  RETURN COALESCE(v_result, jsonb_build_object('exists', false));
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_active_tournament_draft() TO authenticated;
