-- =============================================================================
-- Admin RPCs: team building, playing group generation, signups
-- =============================================================================

-- =============================================================================
-- admin_auto_build_teams
--
-- Clears all existing teams + team assignments for the tournament, then
-- rebuilds them from the tournament_players roster using the chosen method.
--
-- Supported methods:
--   'zipper' - Sort players by handicap index (asc), split into low/high
--              halves, pair lowest-low with lowest-high = Team 1, etc.
--              Odd player out gets their own team (ghost TBD later).
--
-- Teams are named "Team 1", "Team 2", ... in pairing order.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.admin_auto_build_teams(
    p_tournament_id uuid,
    p_method        text DEFAULT 'zipper'
)
RETURNS TABLE (
    teams_created  integer,
    players_paired integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_admin        boolean;
    v_player          record;
    v_players         uuid[];
    v_count           integer;
    v_half            integer;
    v_low_players     uuid[];
    v_high_players    uuid[];
    v_team_id         uuid;
    v_team_num        integer := 0;
    v_teams_created   integer := 0;
    v_players_paired  integer := 0;
    i                 integer;
    v_high_idx        integer;
BEGIN
    -- Admin gate
    SELECT EXISTS (
        SELECT 1
        FROM public.player_auth_mappings pam
        JOIN public.admins a ON a.player_id = pam.player_id
        WHERE pam.auth_user_id = auth.uid()
    ) INTO v_is_admin;

    IF NOT v_is_admin THEN
        RAISE EXCEPTION 'Only admins can auto-build teams';
    END IF;

    IF p_method NOT IN ('zipper') THEN
        RAISE EXCEPTION 'Unknown method: %. Supported: zipper', p_method;
    END IF;

    -- -------------------------------------------------------------------------
    -- Clear existing teams and team assignments for this tournament
    -- -------------------------------------------------------------------------
    UPDATE public.tournament_players
       SET team_id    = NULL,
           updated_at = now()
     WHERE tournament_id = p_tournament_id;

    DELETE FROM public.tournament_teams
     WHERE tournament_id = p_tournament_id;

    -- -------------------------------------------------------------------------
    -- Gather active rostered players ordered by effective handicap index
    -- -------------------------------------------------------------------------
    SELECT array_agg(tp.player_id ORDER BY COALESCE(tp.index_override, p.handicap_index) ASC NULLS LAST)
      INTO v_players
      FROM public.tournament_players tp
      JOIN public.players p ON p.id = tp.player_id
     WHERE tp.tournament_id = p_tournament_id
       AND tp.is_active = true;

    IF v_players IS NULL THEN
        RETURN QUERY SELECT 0, 0;
        RETURN;
    END IF;

    v_count := array_length(v_players, 1);

    -- -------------------------------------------------------------------------
    -- ZIPPER pairing
    -- Sort order is already applied above (ASC by index).
    -- Split: positions 1..half => low, positions half+1..end => high.
    -- Pair: low[1] + high[1], low[2] + high[2], ...
    -- If odd count, last low player gets a solo team.
    -- -------------------------------------------------------------------------
    IF p_method = 'zipper' THEN
        v_half := v_count / 2;

        -- Low half: first v_half elements
        v_low_players  := v_players[1:v_half];
        -- High half: remaining elements (may be longer by 1 if odd)
        v_high_players := v_players[v_half + 1:v_count];

        -- Pair them up: low[i] with high[v_half+1-i] so lowest pairs with highest
        FOR i IN 1..array_length(v_low_players, 1) LOOP
            v_team_num := v_team_num + 1;

            INSERT INTO public.tournament_teams (tournament_id, name, position)
            VALUES (p_tournament_id, 'Team ' || v_team_num, v_team_num)
            RETURNING id INTO v_team_id;

            v_teams_created := v_teams_created + 1;

            -- Assign low player (lowest index first)
            UPDATE public.tournament_players
               SET team_id    = v_team_id,
                   updated_at = now()
             WHERE tournament_id = p_tournament_id
               AND player_id = v_low_players[i];

            v_players_paired := v_players_paired + 1;

            -- Assign high partner in reverse order (highest index pairs with lowest)
            v_high_idx := array_length(v_high_players, 1) + 1 - i;
            IF v_high_idx >= 1 AND v_high_idx <= array_length(v_high_players, 1) THEN
                UPDATE public.tournament_players
                   SET team_id    = v_team_id,
                       updated_at = now()
                 WHERE tournament_id = p_tournament_id
                   AND player_id = v_high_players[v_high_idx];

                v_players_paired := v_players_paired + 1;
            END IF;
        END LOOP;

        -- If odd total, the last high player has no low partner — give them a solo team
        IF array_length(v_high_players, 1) > array_length(v_low_players, 1) THEN
            v_team_num := v_team_num + 1;

            INSERT INTO public.tournament_teams (tournament_id, name, position)
            VALUES (p_tournament_id, 'Team ' || v_team_num, v_team_num)
            RETURNING id INTO v_team_id;

            v_teams_created := v_teams_created + 1;

            UPDATE public.tournament_players
               SET team_id    = v_team_id,
                   updated_at = now()
             WHERE tournament_id = p_tournament_id
               AND player_id = v_high_players[array_length(v_high_players, 1)];

            v_players_paired := v_players_paired + 1;
        END IF;
    END IF;

    RETURN QUERY SELECT v_teams_created, v_players_paired;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_auto_build_teams(uuid, text) TO authenticated;

-- =============================================================================
-- admin_generate_playing_groups_from_teams
--
-- Creates one playing group per tournament_team for a given round.
-- Uses tee times from tournament_round_teams if set.
-- =============================================================================
CREATE OR REPLACE FUNCTION public.admin_generate_playing_groups_from_teams(
  p_tournament_id uuid,
  p_round_id      uuid,
  p_overwrite     boolean DEFAULT false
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
  v_group_id         uuid;
  v_tee_time         time;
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
     ORDER BY tt.position, tt.name
  LOOP
    SELECT trt.tee_time INTO v_tee_time
      FROM public.tournament_round_teams trt
     WHERE trt.round_id = p_round_id AND trt.team_id = v_team.team_id
     LIMIT 1;

    INSERT INTO public.tournament_playing_groups
      (tournament_id, round_id, tee_time, starting_hole)
    VALUES (p_tournament_id, p_round_id, v_tee_time, 1)
    RETURNING id INTO v_group_id;

    v_groups_created := v_groups_created + 1;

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
  END LOOP;

  RETURN jsonb_build_object(
    'success',          true,
    'groups_created',   v_groups_created,
    'players_assigned', v_players_assigned
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_generate_playing_groups_from_teams(uuid, uuid, boolean) TO authenticated;

-- =============================================================================
-- admin_get_tournament_signups_for_teams / admin_import_signups_to_tournament
-- Fix: players table has no display_name column; use p.name instead.
-- =============================================================================
CREATE OR REPLACE FUNCTION public.admin_get_tournament_signups_for_teams(
    p_tournament_id uuid
)
RETURNS TABLE (
    signup_id uuid,
    player_id uuid,
    player_name text,
    player_handicap numeric,
    signed_up_at timestamptz,
    paid_in_full boolean,
    amount_paid numeric,
    payment_method text,
    notes text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_admin boolean;
BEGIN
    SELECT EXISTS (
        SELECT 1
        FROM public.player_auth_mappings pam
        JOIN public.admins a ON a.player_id = pam.player_id
        WHERE pam.auth_user_id = auth.uid()
    ) INTO v_is_admin;

    IF NOT v_is_admin THEN
        RAISE EXCEPTION 'Only admins can view tournament signups for team formation';
    END IF;

    RETURN QUERY
    SELECT
        ts.id as signup_id,
        ts.player_id,
        p.name as player_name,
        p.handicap_index as player_handicap,
        ts.signed_up_at,
        ts.paid_in_full,
        ts.amount_paid,
        ts.payment_method,
        ts.notes
    FROM public.tournament_signups ts
    JOIN public.players p ON p.id = ts.player_id
    WHERE ts.tournament_id = p_tournament_id
    ORDER BY ts.signed_up_at ASC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_get_tournament_signups_for_teams(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_import_signups_to_tournament(
    p_tournament_id uuid,
    p_signup_ids uuid[]
)
RETURNS TABLE (
    imported_count integer,
    tournament_player_ids uuid[]
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_admin boolean;
    v_imported_count integer := 0;
    v_tournament_player_ids uuid[] := ARRAY[]::uuid[];
    v_signup record;
    v_tournament_player_id uuid;
BEGIN
    SELECT EXISTS (
        SELECT 1
        FROM public.player_auth_mappings pam
        JOIN public.admins a ON a.player_id = pam.player_id
        WHERE pam.auth_user_id = auth.uid()
    ) INTO v_is_admin;

    IF NOT v_is_admin THEN
        RAISE EXCEPTION 'Only admins can import signups to tournament';
    END IF;

    FOR v_signup IN
        SELECT ts.*, p.name, p.handicap_index
        FROM public.tournament_signups ts
        JOIN public.players p ON p.id = ts.player_id
        WHERE ts.id = ANY(p_signup_ids)
        AND ts.tournament_id = p_tournament_id
    LOOP
        SELECT id INTO v_tournament_player_id
        FROM public.tournament_players
        WHERE tournament_id = p_tournament_id
        AND player_id = v_signup.player_id;

        IF v_tournament_player_id IS NULL THEN
            INSERT INTO public.tournament_players (
                tournament_id, player_id, is_active, created_at, updated_at
            ) VALUES (
                p_tournament_id, v_signup.player_id, true, now(), now()
            )
            RETURNING id INTO v_tournament_player_id;

            v_imported_count := v_imported_count + 1;
            v_tournament_player_ids := array_append(v_tournament_player_ids, v_tournament_player_id);
        ELSE
            v_tournament_player_ids := array_append(v_tournament_player_ids, v_tournament_player_id);
        END IF;
    END LOOP;

    RETURN QUERY SELECT v_imported_count, v_tournament_player_ids;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_import_signups_to_tournament(uuid, uuid[]) TO authenticated;
