-- =============================================================================
-- Fix: allow deleting tournament_teams even when referenced by playing group
-- assignments. Previously the FK had no ON DELETE action, so deleting a team
-- failed with:
--   update or delete on table "tournament_teams" violates foreign key
--   constraint "tournament_playing_group_players_team_id_fkey"
--
-- ON DELETE SET NULL keeps the player in their group; they just lose the
-- team association (matching tournament_players.team_id behavior).
-- =============================================================================

ALTER TABLE public.tournament_playing_group_players
  DROP CONSTRAINT tournament_playing_group_players_team_id_fkey;

ALTER TABLE public.tournament_playing_group_players
  ADD CONSTRAINT tournament_playing_group_players_team_id_fkey
  FOREIGN KEY (team_id) REFERENCES public.tournament_teams(id)
  ON DELETE SET NULL;

-- =============================================================================
-- admin_generate_playing_groups_mixed_teams
--
-- Builds playing groups for individual-format tournament rounds where no
-- group contains more than one player from the same team. Players without a
-- team are treated as unique teams and can be placed anywhere.
--
-- The algorithm distributes teams round-robin, preferring the least-full
-- group that does not yet contain that team. If a team has more players than
-- there are groups, additional groups are created so the constraint can be
-- satisfied.
--
-- p_start_time: when provided, sequential tee times are assigned starting here.
-- p_interval_minutes: gap between each group's tee time.
-- p_group_size: max players per group (default 4, clamped 2-6).
-- p_overwrite = true  → delete ALL groups first
-- p_overwrite = false → only delete non-submitted groups (preserves submitted)
-- =============================================================================

CREATE OR REPLACE FUNCTION public.admin_generate_playing_groups_mixed_teams(
  p_tournament_id    uuid,
  p_round_id         uuid,
  p_start_time       time    DEFAULT NULL,
  p_interval_minutes integer DEFAULT 10,
  p_group_size       integer DEFAULT 4,
  p_overwrite        boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin         boolean;
  v_total_players    integer;
  v_max_team_size    integer;
  v_num_groups       integer;
  v_group_id         uuid;
  v_tee_time         time;
  v_groups_created   integer := 0;
  v_players_assigned integer := 0;
  v_team             RECORD;
  v_player           RECORD;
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

  -- Clamp inputs
  p_group_size := GREATEST(2, LEAST(p_group_size, 6));
  p_interval_minutes := GREATEST(1, p_interval_minutes);

  -- Clear existing non-submitted groups for this round
  IF p_overwrite THEN
    DELETE FROM public.tournament_playing_groups
     WHERE tournament_id = p_tournament_id AND round_id = p_round_id;
  ELSE
    DELETE FROM public.tournament_playing_groups
     WHERE tournament_id = p_tournament_id AND round_id = p_round_id
       AND is_submitted = false;
  END IF;

  -- Temporary working tables
  DROP TABLE IF EXISTS tmp_mixed_players;
  DROP TABLE IF EXISTS tmp_mixed_groups;

  CREATE TEMP TABLE tmp_mixed_players (
    player_id uuid PRIMARY KEY,
    team_id   uuid,
    eff_index numeric,
    name      text,
    assigned  boolean DEFAULT false
  ) ON COMMIT DROP;

  CREATE TEMP TABLE tmp_mixed_groups (
    slot_idx integer PRIMARY KEY,
    group_id uuid NOT NULL,
    player_count integer DEFAULT 0
  ) ON COMMIT DROP;

  -- Load active players not already in a submitted group
  INSERT INTO tmp_mixed_players (player_id, team_id, eff_index, name)
  SELECT tp.player_id,
         tp.team_id,
         COALESCE(tp.index_override, p.handicap_index, 999) AS eff_index,
         p.name
    FROM public.tournament_players tp
    JOIN public.players p ON p.id = tp.player_id
   WHERE tp.tournament_id = p_tournament_id
     AND tp.is_active = true
     AND NOT EXISTS (
       SELECT 1
         FROM public.tournament_playing_group_players pgp
         JOIN public.tournament_playing_groups tpg ON tpg.id = pgp.group_id
        WHERE pgp.player_id = tp.player_id
          AND pgp.round_id = p_round_id
          AND tpg.is_submitted = true
     )
   ORDER BY 3 ASC, p.name ASC;

  SELECT COUNT(*) INTO v_total_players FROM tmp_mixed_players;

  IF v_total_players = 0 THEN
    RETURN jsonb_build_object(
      'success',          true,
      'groups_created',   0,
      'players_assigned', 0
    );
  END IF;

  -- Need at least ceil(total / group_size) groups, and at least as many groups
  -- as the largest team size so teammates can be spread out.
  SELECT COALESCE(MAX(team_size), 0)
    INTO v_max_team_size
    FROM (
      SELECT COUNT(*) AS team_size
        FROM tmp_mixed_players
       WHERE team_id IS NOT NULL
       GROUP BY team_id
    ) ts;

  v_num_groups := GREATEST(
    CEIL(v_total_players::numeric / p_group_size),
    v_max_team_size,
    1
  );

  -- Create empty groups with tee times
  FOR i IN 0..v_num_groups - 1 LOOP
    IF p_start_time IS NOT NULL THEN
      v_tee_time := p_start_time + (i * p_interval_minutes * interval '1 minute');
    ELSE
      v_tee_time := NULL;
    END IF;

    INSERT INTO public.tournament_playing_groups
      (tournament_id, round_id, tee_time, starting_hole)
    VALUES (p_tournament_id, p_round_id, v_tee_time, 1)
    RETURNING id INTO v_group_id;

    INSERT INTO tmp_mixed_groups (slot_idx, group_id)
    VALUES (i, v_group_id);

    v_groups_created := v_groups_created + 1;
  END LOOP;

  -- Assign players, one team at a time, largest teams first so they get the
  -- most spread. Each player from a team goes into the least-full group that
  -- does not already contain that team.
  FOR v_team IN
    SELECT team_id, COUNT(*) AS team_size
      FROM tmp_mixed_players
     WHERE team_id IS NOT NULL
     GROUP BY team_id
     ORDER BY team_size DESC, team_id ASC
  LOOP
    FOR v_player IN
      SELECT player_id
        FROM tmp_mixed_players
       WHERE team_id = v_team.team_id
         AND assigned = false
    LOOP
      SELECT g.group_id
        INTO v_group_id
        FROM tmp_mixed_groups g
       WHERE NOT EXISTS (
         SELECT 1
           FROM public.tournament_playing_group_players pgp
          WHERE pgp.group_id = g.group_id
            AND pgp.team_id = v_team.team_id
       )
       ORDER BY g.player_count ASC, g.slot_idx ASC
       LIMIT 1;

      -- Fallback (should not happen when num_groups >= max_team_size): pick the
      -- least-full group overall.
      IF v_group_id IS NULL THEN
        SELECT g.group_id
          INTO v_group_id
          FROM tmp_mixed_groups g
         ORDER BY g.player_count ASC, g.slot_idx ASC
         LIMIT 1;
      END IF;

      INSERT INTO public.tournament_playing_group_players
        (group_id, player_id, team_id, round_id)
      VALUES (v_group_id, v_player.player_id, v_team.team_id, p_round_id)
      ON CONFLICT (group_id, player_id) DO NOTHING;

      UPDATE tmp_mixed_groups
         SET player_count = player_count + 1
       WHERE group_id = v_group_id;

      UPDATE tmp_mixed_players
         SET assigned = true
       WHERE player_id = v_player.player_id;

      v_players_assigned := v_players_assigned + 1;
    END LOOP;
  END LOOP;

  -- Place players without a team into the least-full groups
  FOR v_player IN
    SELECT player_id
      FROM tmp_mixed_players
     WHERE team_id IS NULL
       AND assigned = false
  LOOP
    SELECT g.group_id
      INTO v_group_id
      FROM tmp_mixed_groups g
     ORDER BY g.player_count ASC, g.slot_idx ASC
     LIMIT 1;

    INSERT INTO public.tournament_playing_group_players
      (group_id, player_id, team_id, round_id)
    VALUES (v_group_id, v_player.player_id, NULL, p_round_id)
    ON CONFLICT (group_id, player_id) DO NOTHING;

    UPDATE tmp_mixed_groups
       SET player_count = player_count + 1
     WHERE group_id = v_group_id;

    UPDATE tmp_mixed_players
       SET assigned = true
     WHERE player_id = v_player.player_id;

    v_players_assigned := v_players_assigned + 1;
  END LOOP;

  RETURN jsonb_build_object(
    'success',          true,
    'groups_created',   v_groups_created,
    'players_assigned', v_players_assigned
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_generate_playing_groups_mixed_teams(uuid, uuid, time, integer, integer, boolean) TO authenticated;
