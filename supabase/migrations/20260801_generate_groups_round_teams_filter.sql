-- =============================================================================
-- admin_generate_playing_groups_from_teams: honor per-round team selection.
--
-- The "Teams Playing This Round" picker writes tournament_round_teams, but the
-- generator looped over EVERY tournament_teams row and only consulted
-- tournament_round_teams for a team's stored tee time -- so "Build From Teams"
-- grouped all 108 players even when a round had only ~54 selected.
--
-- Fix: restrict the team loop to the round's assigned teams when the round has
-- ANY tournament_round_teams rows; otherwise (no per-round selection) include
-- all teams exactly as before. Everything else is unchanged from
-- 20260625_generate_groups_add_start_time.sql.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.admin_generate_playing_groups_from_teams(
  p_tournament_id    uuid,
  p_round_id         uuid,
  p_overwrite        boolean DEFAULT false,
  p_start_time       time    DEFAULT NULL,
  p_interval_minutes integer DEFAULT 10,
  p_teams_per_group  integer DEFAULT 1
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_player_id uuid;
  v_is_admin         boolean;
  v_team             RECORD;
  v_player           RECORD;
  v_group_id         uuid    := NULL;
  v_tee_time         time;
  v_group_slot       integer := 0;   -- which group slot we're filling (0-based)
  v_team_in_group    integer := 0;   -- how many teams placed in current group
  v_groups_created   integer := 0;
  v_players_assigned integer := 0;
BEGIN
  SELECT pam.player_id INTO v_caller_player_id
    FROM public.player_auth_mappings pam
   WHERE pam.auth_user_id = auth.uid()
   LIMIT 1;

  IF v_caller_player_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'Player profile not found');
  END IF;

  SELECT EXISTS (SELECT 1 FROM public.admins WHERE player_id = v_caller_player_id)
    INTO v_is_admin;

  IF NOT v_is_admin THEN
    RETURN jsonb_build_object('success', false, 'message', 'Admin access required');
  END IF;

  -- Clamp teams_per_group
  p_teams_per_group := GREATEST(1, LEAST(p_teams_per_group, 4));

  IF p_overwrite THEN
    DELETE FROM public.tournament_playing_groups
     WHERE tournament_id = p_tournament_id AND round_id = p_round_id;
  ELSE
    DELETE FROM public.tournament_playing_groups
     WHERE tournament_id = p_tournament_id AND round_id = p_round_id
       AND is_submitted = false;
  END IF;

  FOR v_team IN
    SELECT tt.id AS team_id
      FROM public.tournament_teams tt
     WHERE tt.tournament_id = p_tournament_id
       -- Honor per-round team selection: if this round has any teams assigned,
       -- restrict to them; otherwise include all teams (no selection made).
       AND (
         NOT EXISTS (
           SELECT 1 FROM public.tournament_round_teams trt
            WHERE trt.round_id = p_round_id
         )
         OR EXISTS (
           SELECT 1 FROM public.tournament_round_teams trt
            WHERE trt.round_id = p_round_id AND trt.team_id = tt.id
         )
       )
     ORDER BY tt.position, tt.name
  LOOP
    -- Start a new group when group is full or this is the first team
    IF v_group_id IS NULL OR v_team_in_group >= p_teams_per_group THEN
      IF p_start_time IS NOT NULL THEN
        v_tee_time := p_start_time + (v_group_slot * p_interval_minutes * interval '1 minute');
      ELSE
        -- Fall back to the first team in this group's stored tee time
        SELECT trt.tee_time INTO v_tee_time
          FROM public.tournament_round_teams trt
         WHERE trt.round_id = p_round_id AND trt.team_id = v_team.team_id
         LIMIT 1;
      END IF;

      INSERT INTO public.tournament_playing_groups
        (tournament_id, round_id, tee_time, starting_hole)
      VALUES (p_tournament_id, p_round_id, v_tee_time, 1)
      RETURNING id INTO v_group_id;

      v_groups_created  := v_groups_created + 1;
      v_group_slot      := v_group_slot + 1;
      v_team_in_group   := 0;
    END IF;

    -- Assign all active players from this team into the current group
    FOR v_player IN
      SELECT tp.player_id
        FROM public.tournament_players tp
       WHERE tp.tournament_id = p_tournament_id
         AND tp.team_id = v_team.team_id
         AND tp.is_active = true
         AND NOT EXISTS (
           SELECT 1 FROM public.tournament_playing_group_players pgp
            WHERE pgp.player_id = tp.player_id AND pgp.round_id = p_round_id
         )
    LOOP
      INSERT INTO public.tournament_playing_group_players
        (group_id, player_id, team_id, round_id)
      VALUES (v_group_id, v_player.player_id, v_team.team_id, p_round_id)
      ON CONFLICT (group_id, player_id) DO NOTHING;

      v_players_assigned := v_players_assigned + 1;
    END LOOP;

    v_team_in_group := v_team_in_group + 1;
  END LOOP;

  RETURN jsonb_build_object(
    'success',          true,
    'groups_created',   v_groups_created,
    'players_assigned', v_players_assigned
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_generate_playing_groups_from_teams(uuid, uuid, boolean, time, integer, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_generate_playing_groups_from_teams(uuid, uuid, boolean, time, integer) TO authenticated;
