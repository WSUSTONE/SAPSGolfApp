-- get_team_live_scorecard
--
-- Returns every member of a best-ball team for a round — across *all* playing
-- groups — so disjoint partners (a 2-man team split across two tee times /
-- groups) can be shown together on one scorecard with a live combined best ball.
--
-- The existing get_playing_group_scorecard is group-scoped and hides a
-- non-member's per-hole scores until their group submits. This function is
-- team-scoped instead: it returns the caller's own team's per-hole scores
-- regardless of which group each member is in and regardless of submission
-- state. Access is gated to members of the team (or admins) so a player only
-- ever sees their *own* team's live scores — never another team's.
--
-- SECURITY DEFINER: bypasses RLS so the data is correct independent of the
-- tournament_scores select policy. Realtime delivery is handled best-effort by
-- the client (subscription + periodic refetch).

CREATE OR REPLACE FUNCTION public.get_team_live_scorecard(
  p_team_id  uuid,
  p_round_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_player_id uuid;
  v_is_admin         boolean;
  v_tournament_id    uuid;
  v_caller_on_team   boolean;
  v_result           jsonb;
BEGIN
  SELECT pam.player_id INTO v_caller_player_id
    FROM public.player_auth_mappings pam
   WHERE pam.auth_user_id = auth.uid()
   LIMIT 1;

  -- Resolve tournament from the team
  SELECT tt.tournament_id INTO v_tournament_id
    FROM public.tournament_teams tt
   WHERE tt.id = p_team_id;

  IF v_tournament_id IS NULL THEN
    RETURN jsonb_build_object('error', 'Team not found');
  END IF;

  SELECT EXISTS (SELECT 1 FROM public.admins WHERE player_id = v_caller_player_id)
    INTO v_is_admin;

  -- Caller must be on this team (or an admin)
  SELECT EXISTS (
    SELECT 1 FROM public.tournament_players tp
     WHERE tp.tournament_id = v_tournament_id
       AND tp.team_id       = p_team_id
       AND tp.player_id     = v_caller_player_id
  ) INTO v_caller_on_team;

  IF NOT v_caller_on_team AND NOT v_is_admin THEN
    RETURN jsonb_build_object('error', 'Not authorized for this team');
  END IF;

  SELECT jsonb_build_object(
    'team_id',  p_team_id,
    'round_id', p_round_id,
    'players', COALESCE(jsonb_agg(
      jsonb_build_object(
        'player_id',        tp.player_id,
        'player_name',      p.name,
        'team_id',          tp.team_id,
        'team_name',        tt.name,
        'handicap_index',   COALESCE(tp.index_override, p.handicap_index),
        'tee_id',           tp.tee_id,
        'tee_slope',        t.slope,
        'tee_rating',       t.rating,
        'tee_par_total',    t.par_total,
        'tee_name',         t.name,
        'gross_score',      ts.gross_score,
        'net_score',        ts.net_score,
        'hole_scores',      ts.hole_scores,
        'playing_group_id', ts.playing_group_id,
        'is_submitted',     COALESCE(ts.is_submitted, false)
      )
      ORDER BY p.name
    ), '[]'::jsonb)
  )
  INTO v_result
  FROM public.tournament_players tp
  JOIN public.players p          ON p.id = tp.player_id
  JOIN public.tournament_teams tt ON tt.id = tp.team_id
  LEFT JOIN public.tees t        ON t.id = tp.tee_id
  -- One score row per player per round (UNIQUE round_id/player_id upstream);
  -- not filtered by playing_group_id so a partner in another group is included.
  LEFT JOIN public.tournament_scores ts
    ON ts.round_id  = p_round_id
   AND ts.player_id = tp.player_id
  WHERE tp.tournament_id = v_tournament_id
    AND tp.team_id       = p_team_id
    AND tp.is_active     = true;

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_team_live_scorecard(uuid, uuid) TO authenticated;
