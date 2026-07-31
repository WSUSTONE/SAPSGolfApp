-- =============================================================================
-- admin_generate_playing_groups_by_bucket: add p_scramble / p_seed so each
-- round can use independently randomized A/B/C bucket offsets instead of the
-- fixed 1-2-3 rotation. This breaks the repeating player pairs that show up
-- when the same player always meets the same other-bucket player from a
-- neighboring team.
--
-- When p_scramble is true, p_seed selects a deterministic hash ordering of
-- three distinct non-zero team offsets. A/B/C buckets use those offsets:
--   A slot <- team (i + a_off) mod N
--   B slot <- team (i + b_off) mod N
--   C slot <- team (i + c_off) mod N
-- The three offsets are chosen from 1..N-1 so they never collide with the
-- captain slot (i + 0).
--
-- When p_scramble is false, the original p_offset 1/2/3 rotation is used.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.admin_generate_playing_groups_by_bucket(
  p_tournament_id    uuid,
  p_round_id         uuid,
  p_start_time       time    DEFAULT NULL,
  p_interval_minutes integer DEFAULT 10,
  p_overwrite        boolean DEFAULT false,
  p_offset           integer DEFAULT 0,
  p_scramble         boolean DEFAULT false,
  p_seed             integer DEFAULT 0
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

  p_offset := ((p_offset % v_team_count) + v_team_count) % v_team_count;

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

  DROP TABLE IF EXISTS tmp_bucket_offsets;
  CREATE TEMP TABLE tmp_bucket_offsets (
    bucket   text PRIMARY KEY,
    offset_n integer NOT NULL
  ) ON COMMIT DROP;

  IF p_scramble THEN
    INSERT INTO tmp_bucket_offsets (bucket, offset_n)
    WITH candidates AS (
      SELECT off FROM generate_series(1, v_team_count - 1) AS off
    ),
    a_off AS (
      SELECT 'A' AS bucket, off
        FROM candidates
       ORDER BY md5(p_seed::text || 'A' || off::text)
       LIMIT 1
    ),
    b_off AS (
      SELECT 'B' AS bucket, off
        FROM candidates
       WHERE off <> (SELECT off FROM a_off)
       ORDER BY md5(p_seed::text || 'B' || off::text)
       LIMIT 1
    ),
    c_off AS (
      SELECT 'C' AS bucket, off
        FROM candidates
       WHERE off NOT IN (SELECT off FROM a_off UNION ALL SELECT off FROM b_off)
       ORDER BY md5(p_seed::text || 'C' || off::text)
       LIMIT 1
    )
    SELECT 'captain', 0
    UNION ALL SELECT * FROM a_off
    UNION ALL SELECT * FROM b_off
    UNION ALL SELECT * FROM c_off;
  ELSE
    INSERT INTO tmp_bucket_offsets (bucket, offset_n)
    VALUES
      ('captain', 0),
      ('A',       (1 + p_offset) % v_team_count),
      ('B',       (2 + p_offset) % v_team_count),
      ('C',       (3 + p_offset) % v_team_count);
  END IF;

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

    FOR v_team_id, v_player_id IN
      SELECT bt.team_id, bp.player_id
        FROM tmp_bucket_offsets bo
        JOIN tmp_bucket_teams bt ON bt.idx = (i + bo.offset_n) % v_team_count
        LEFT JOIN tmp_bucket_players bp ON bp.team_id = bt.team_id AND bp.bucket = bo.bucket
        ORDER BY CASE bo.bucket WHEN 'captain' THEN 0 WHEN 'A' THEN 1 WHEN 'B' THEN 2 ELSE 3 END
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

GRANT EXECUTE ON FUNCTION public.admin_generate_playing_groups_by_bucket(uuid, uuid, time, integer, boolean, integer, boolean, integer) TO authenticated;
