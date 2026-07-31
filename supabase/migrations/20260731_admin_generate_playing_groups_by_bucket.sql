-- =============================================================================
-- admin_generate_playing_groups_by_bucket
--
-- Builds physical playing groups (foursomes) for a draft-based tournament so
-- that each group has one player from each draft bucket (captain, A, B, C),
-- and no two players in a group are on the same drafted team.
--
-- Algorithm: order the tournament's teams (position, name). For team index i
-- (0-based, N = team count):
--   captain slot <- captain of team i
--   A slot       <- bucket 'A' player of team (i+1) mod N
--   B slot       <- bucket 'B' player of team (i+2) mod N
--   C slot       <- bucket 'C' player of team (i+3) mod N
-- Since offsets 0/1/2/3 are distinct mod N (requires N >= 4), every group
-- draws from 4 different teams. If a bucket slot has no real player (e.g. a
-- ghost-drafted bucket with no physical body), that group is simply left
-- with fewer than 4 players — this is expected and does not affect scoring,
-- since ghost scoring is handled independently via ghost_for_team_id.
--
-- Requires a completed tournament_drafts row for the tournament.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.admin_generate_playing_groups_by_bucket(
  p_tournament_id    uuid,
  p_round_id         uuid,
  p_start_time       time    DEFAULT NULL,
  p_interval_minutes integer DEFAULT 10,
  p_overwrite        boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin         boolean;
  v_draft_id         uuid;
  v_team_count       integer;
  v_groups_created   integer := 0;
  v_players_assigned integer := 0;
  v_group_id         uuid;
  v_tee_time         time;
  v_player_id        uuid;
  v_team_id          uuid;
  i                  integer;
BEGIN
  SELECT EXISTS (
    SELECT 1
      FROM public.player_auth_mappings pam
      JOIN public.admins a ON a.player_id = pam.player_id
     WHERE pam.auth_user_id = auth.uid()
  ) INTO v_is_admin;

  IF NOT v_is_admin THEN
    RETURN jsonb_build_object('success', false, 'message', 'Admin access required');
  END IF;

  SELECT id INTO v_draft_id
    FROM public.tournament_drafts
   WHERE tournament_id = p_tournament_id
     AND status = 'complete'
   ORDER BY updated_at DESC
   LIMIT 1;

  IF v_draft_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'No completed draft found for this tournament');
  END IF;

  DROP TABLE IF EXISTS tmp_bucket_teams;
  CREATE TEMP TABLE tmp_bucket_teams (
    idx      integer PRIMARY KEY,
    team_id  uuid NOT NULL
  ) ON COMMIT DROP;

  INSERT INTO tmp_bucket_teams (idx, team_id)
  SELECT ROW_NUMBER() OVER (ORDER BY tt.position, tt.name) - 1, tt.id
    FROM public.tournament_teams tt
   WHERE tt.tournament_id = p_tournament_id;

  SELECT COUNT(*) INTO v_team_count FROM tmp_bucket_teams;

  IF v_team_count < 4 THEN
    RETURN jsonb_build_object('success', false, 'message', 'Need at least 4 teams to build bucket-based groups');
  END IF;

  -- One real, active player per (team_id, bucket), sourced from the current
  -- roster (tournament_players.team_id is authoritative post-draft).
  DROP TABLE IF EXISTS tmp_bucket_players;
  CREATE TEMP TABLE tmp_bucket_players (
    team_id  uuid,
    bucket   text,
    player_id uuid,
    PRIMARY KEY (team_id, bucket)
  ) ON COMMIT DROP;

  INSERT INTO tmp_bucket_players (team_id, bucket, player_id)
  SELECT tp.team_id, tdp.bucket, tp.player_id
    FROM public.tournament_players tp
    JOIN public.tournament_draft_players tdp
      ON tdp.player_id = tp.player_id
     AND tdp.draft_id = v_draft_id
   WHERE tp.tournament_id = p_tournament_id
     AND tp.is_active = true
     AND tp.team_id IS NOT NULL;

  IF p_overwrite THEN
    DELETE FROM public.tournament_playing_groups
     WHERE tournament_id = p_tournament_id AND round_id = p_round_id;
  ELSE
    DELETE FROM public.tournament_playing_groups
     WHERE tournament_id = p_tournament_id AND round_id = p_round_id
       AND is_submitted = false;
  END IF;

  FOR i IN 0..v_team_count - 1 LOOP
    IF p_start_time IS NOT NULL THEN
      v_tee_time := p_start_time + (i * p_interval_minutes * interval '1 minute');
    ELSE
      v_tee_time := NULL;
    END IF;

    INSERT INTO public.tournament_playing_groups
      (tournament_id, round_id, tee_time, starting_hole)
    VALUES (p_tournament_id, p_round_id, v_tee_time, 1)
    RETURNING id INTO v_group_id;

    v_groups_created := v_groups_created + 1;

    -- One slot per bucket, each pulled from a different rotated team offset.
    FOR v_team_id, v_player_id IN
      SELECT bt.team_id, bp.player_id
        FROM (VALUES
          ('captain', 0),
          ('A',       1),
          ('B',       2),
          ('C',       3)
        ) AS roles(bucket, offset_n)
        JOIN tmp_bucket_teams bt ON bt.idx = (i + roles.offset_n::integer) % v_team_count
        LEFT JOIN tmp_bucket_players bp ON bp.team_id = bt.team_id AND bp.bucket = roles.bucket
    LOOP
      IF v_player_id IS NOT NULL THEN
        INSERT INTO public.tournament_playing_group_players
          (group_id, player_id, team_id, round_id)
        VALUES (v_group_id, v_player_id, v_team_id, p_round_id)
        ON CONFLICT (group_id, player_id) DO NOTHING;

        v_players_assigned := v_players_assigned + 1;
      END IF;
    END LOOP;
  END LOOP;

  RETURN jsonb_build_object(
    'success',          true,
    'groups_created',   v_groups_created,
    'players_assigned', v_players_assigned
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_generate_playing_groups_by_bucket(uuid, uuid, time, integer, boolean) TO authenticated;
