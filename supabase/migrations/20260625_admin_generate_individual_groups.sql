-- =============================================================================
-- admin_generate_playing_groups_individual
--
-- Builds sequential playing groups for individual-format tournament rounds
-- (net, gross, horse_race, etc.).  Players are ordered by handicap index
-- (ascending) then alphabetically and packed into groups of up to p_group_size.
-- Each group gets a tee time starting at p_start_time with p_interval_minutes
-- between groups.
--
-- p_overwrite = true  → delete ALL non-submitted groups first
-- p_overwrite = false → only delete non-submitted groups (preserves submitted)
-- =============================================================================

CREATE OR REPLACE FUNCTION public.admin_generate_playing_groups_individual(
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
  v_player           RECORD;
  v_group_id         uuid;
  v_groups_created   integer := 0;
  v_players_assigned integer := 0;
  v_slot             integer := 0;   -- current group slot index (0-based)
  v_pos_in_group     integer := 0;   -- position within current group
  v_tee_time         time;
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

  -- Clamp group size to reasonable bounds
  p_group_size := GREATEST(2, LEAST(p_group_size, 6));

  -- Clear existing non-submitted groups for this round
  IF p_overwrite THEN
    DELETE FROM public.tournament_playing_groups
     WHERE tournament_id = p_tournament_id AND round_id = p_round_id;
  ELSE
    DELETE FROM public.tournament_playing_groups
     WHERE tournament_id = p_tournament_id AND round_id = p_round_id
       AND is_submitted = false;
  END IF;

  -- Iterate players ordered by handicap index asc, then name
  FOR v_player IN
    SELECT tp.player_id,
           COALESCE(tp.index_override, p.handicap_index, 999) AS eff_index,
           p.name
      FROM public.tournament_players tp
      JOIN public.players p ON p.id = tp.player_id
     WHERE tp.tournament_id = p_tournament_id
       AND tp.is_active = true
       -- skip players already in a submitted group for this round
       AND NOT EXISTS (
         SELECT 1
           FROM public.tournament_playing_group_players pgp
           JOIN public.tournament_playing_groups tpg ON tpg.id = pgp.group_id
          WHERE pgp.player_id = tp.player_id
            AND pgp.round_id = p_round_id
            AND tpg.is_submitted = true
       )
     ORDER BY eff_index ASC, p.name ASC
  LOOP
    -- Start a new group when at the beginning or group is full
    IF v_pos_in_group = 0 THEN
      -- Calculate tee time for this slot
      IF p_start_time IS NOT NULL THEN
        v_tee_time := p_start_time + (v_slot * p_interval_minutes * interval '1 minute');
      ELSE
        v_tee_time := NULL;
      END IF;

      INSERT INTO public.tournament_playing_groups
        (tournament_id, round_id, tee_time, starting_hole)
      VALUES (p_tournament_id, p_round_id, v_tee_time, 1)
      RETURNING id INTO v_group_id;

      v_groups_created := v_groups_created + 1;
      v_slot           := v_slot + 1;
    END IF;

    INSERT INTO public.tournament_playing_group_players
      (group_id, player_id, team_id, round_id)
    VALUES (v_group_id, v_player.player_id, NULL, p_round_id)
    ON CONFLICT (group_id, player_id) DO NOTHING;

    v_players_assigned := v_players_assigned + 1;
    v_pos_in_group     := (v_pos_in_group + 1) % p_group_size;
  END LOOP;

  RETURN jsonb_build_object(
    'success',          true,
    'groups_created',   v_groups_created,
    'players_assigned', v_players_assigned
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_generate_playing_groups_individual(uuid, uuid, time, integer, integer, boolean) TO authenticated;
