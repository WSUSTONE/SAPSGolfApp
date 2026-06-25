-- =============================================================================
-- Add 'bucket_random' method to admin_auto_build_teams
--
-- Algorithm:
--   1. Sort all rostered players by effective handicap index ASC.
--   2. Divide into 4 equal-ish buckets (last bucket absorbs remainders).
--   3. Repeat until all players are paired:
--      a. Pick a random bucket that still has players.
--      b. Pick a second random bucket that has players AND is different from (a).
--         If no other non-empty bucket exists, fall back to any non-empty bucket.
--      c. Remove one random player from each chosen bucket and pair them as a team.
--   4. If an odd player is left alone in a bucket, give them a solo team.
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

    -- Bucket-random variables
    v_num_buckets     integer := 4;
    v_bucket_size     integer;
    v_bucket_1        uuid[];
    v_bucket_2        uuid[];
    v_bucket_3        uuid[];
    v_bucket_4        uuid[];
    v_bucket_a        integer;
    v_bucket_b        integer;
    v_pick_idx        integer;
    v_player_a        uuid;
    v_player_b        uuid;
    v_remaining       integer;
    v_nonempty        integer[];
    v_nonempty_count  integer;
    v_attempt         integer;
    v_bucket_len      integer;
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

    IF p_method NOT IN ('zipper', 'bucket_random') THEN
        RAISE EXCEPTION 'Unknown method: %. Supported: zipper, bucket_random', p_method;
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

    -- =========================================================================
    -- ZIPPER pairing
    -- =========================================================================
    IF p_method = 'zipper' THEN
        v_half := v_count / 2;

        v_low_players  := v_players[1:v_half];
        v_high_players := v_players[v_half + 1:v_count];

        FOR i IN 1..array_length(v_low_players, 1) LOOP
            v_team_num := v_team_num + 1;

            INSERT INTO public.tournament_teams (tournament_id, name, position)
            VALUES (p_tournament_id, 'Team ' || v_team_num, v_team_num)
            RETURNING id INTO v_team_id;

            v_teams_created := v_teams_created + 1;

            UPDATE public.tournament_players
               SET team_id    = v_team_id,
                   updated_at = now()
             WHERE tournament_id = p_tournament_id
               AND player_id = v_low_players[i];

            v_players_paired := v_players_paired + 1;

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

        -- Odd player out — solo team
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

    -- =========================================================================
    -- BUCKET RANDOM pairing
    --
    -- Split sorted players into 4 equal-ish buckets (last absorbs remainders).
    -- Repeatedly pick two different non-empty buckets at random, then pull one
    -- random player from each to form a team.
    -- If only one bucket remains non-empty, pull both players from it.
    -- Odd solo player gets their own team.
    -- =========================================================================
    IF p_method = 'bucket_random' THEN
        v_bucket_size := v_count / v_num_buckets;  -- floor division

        -- Build 4 separate buckets; last bucket absorbs remainders
        v_bucket_1 := v_players[1                     : v_bucket_size];
        v_bucket_2 := v_players[v_bucket_size + 1     : v_bucket_size * 2];
        v_bucket_3 := v_players[v_bucket_size * 2 + 1 : v_bucket_size * 3];
        v_bucket_4 := v_players[v_bucket_size * 3 + 1 : v_count];

        -- Helper: get current length of a bucket by index (NULL-safe)
        -- We use a nested function approach via CASE below.

        LOOP
            -- Count remaining players
            v_remaining :=
                COALESCE(array_length(v_bucket_1, 1), 0) +
                COALESCE(array_length(v_bucket_2, 1), 0) +
                COALESCE(array_length(v_bucket_3, 1), 0) +
                COALESCE(array_length(v_bucket_4, 1), 0);

            EXIT WHEN v_remaining < 1;

            -- Build non-empty bucket index list
            v_nonempty := ARRAY[]::integer[];
            IF COALESCE(array_length(v_bucket_1, 1), 0) > 0 THEN v_nonempty := v_nonempty || 1; END IF;
            IF COALESCE(array_length(v_bucket_2, 1), 0) > 0 THEN v_nonempty := v_nonempty || 2; END IF;
            IF COALESCE(array_length(v_bucket_3, 1), 0) > 0 THEN v_nonempty := v_nonempty || 3; END IF;
            IF COALESCE(array_length(v_bucket_4, 1), 0) > 0 THEN v_nonempty := v_nonempty || 4; END IF;
            v_nonempty_count := array_length(v_nonempty, 1);

            EXIT WHEN v_nonempty_count = 0;

            -- Pick bucket A randomly
            v_bucket_a := v_nonempty[1 + (floor(random() * v_nonempty_count))::integer];

            IF v_remaining = 1 THEN
                -- Last solo player: give them their own team
                v_bucket_len := CASE v_bucket_a
                    WHEN 1 THEN array_length(v_bucket_1, 1)
                    WHEN 2 THEN array_length(v_bucket_2, 1)
                    WHEN 3 THEN array_length(v_bucket_3, 1)
                    ELSE        array_length(v_bucket_4, 1)
                END;
                v_pick_idx := 1 + (floor(random() * v_bucket_len))::integer;
                v_player_a := CASE v_bucket_a
                    WHEN 1 THEN v_bucket_1[v_pick_idx]
                    WHEN 2 THEN v_bucket_2[v_pick_idx]
                    WHEN 3 THEN v_bucket_3[v_pick_idx]
                    ELSE        v_bucket_4[v_pick_idx]
                END;
                -- Clear bucket
                IF v_bucket_a = 1 THEN v_bucket_1 := ARRAY[]::uuid[];
                ELSIF v_bucket_a = 2 THEN v_bucket_2 := ARRAY[]::uuid[];
                ELSIF v_bucket_a = 3 THEN v_bucket_3 := ARRAY[]::uuid[];
                ELSE v_bucket_4 := ARRAY[]::uuid[];
                END IF;

                v_team_num := v_team_num + 1;
                INSERT INTO public.tournament_teams (tournament_id, name, position)
                VALUES (p_tournament_id, 'Team ' || v_team_num, v_team_num)
                RETURNING id INTO v_team_id;
                v_teams_created := v_teams_created + 1;

                UPDATE public.tournament_players
                   SET team_id = v_team_id, updated_at = now()
                 WHERE tournament_id = p_tournament_id AND player_id = v_player_a;
                v_players_paired := v_players_paired + 1;

            ELSE
                -- Pick bucket B: different from A if possible
                v_bucket_b := v_bucket_a;
                IF v_nonempty_count > 1 THEN
                    v_attempt := 0;
                    WHILE v_bucket_b = v_bucket_a AND v_attempt < 20 LOOP
                        v_bucket_b := v_nonempty[1 + (floor(random() * v_nonempty_count))::integer];
                        v_attempt := v_attempt + 1;
                    END LOOP;
                END IF;

                -- Pull player from bucket A
                v_bucket_len := CASE v_bucket_a
                    WHEN 1 THEN array_length(v_bucket_1, 1)
                    WHEN 2 THEN array_length(v_bucket_2, 1)
                    WHEN 3 THEN array_length(v_bucket_3, 1)
                    ELSE        array_length(v_bucket_4, 1)
                END;
                v_pick_idx := 1 + (floor(random() * v_bucket_len))::integer;
                v_player_a := CASE v_bucket_a
                    WHEN 1 THEN v_bucket_1[v_pick_idx]
                    WHEN 2 THEN v_bucket_2[v_pick_idx]
                    WHEN 3 THEN v_bucket_3[v_pick_idx]
                    ELSE        v_bucket_4[v_pick_idx]
                END;
                -- Remove player from bucket A
                IF v_bucket_a = 1 THEN
                    v_bucket_1 := v_bucket_1[1:v_pick_idx-1] || v_bucket_1[v_pick_idx+1:array_length(v_bucket_1,1)];
                ELSIF v_bucket_a = 2 THEN
                    v_bucket_2 := v_bucket_2[1:v_pick_idx-1] || v_bucket_2[v_pick_idx+1:array_length(v_bucket_2,1)];
                ELSIF v_bucket_a = 3 THEN
                    v_bucket_3 := v_bucket_3[1:v_pick_idx-1] || v_bucket_3[v_pick_idx+1:array_length(v_bucket_3,1)];
                ELSE
                    v_bucket_4 := v_bucket_4[1:v_pick_idx-1] || v_bucket_4[v_pick_idx+1:array_length(v_bucket_4,1)];
                END IF;

                -- Pull player from bucket B
                v_bucket_len := CASE v_bucket_b
                    WHEN 1 THEN array_length(v_bucket_1, 1)
                    WHEN 2 THEN array_length(v_bucket_2, 1)
                    WHEN 3 THEN array_length(v_bucket_3, 1)
                    ELSE        array_length(v_bucket_4, 1)
                END;
                v_pick_idx := 1 + (floor(random() * v_bucket_len))::integer;
                v_player_b := CASE v_bucket_b
                    WHEN 1 THEN v_bucket_1[v_pick_idx]
                    WHEN 2 THEN v_bucket_2[v_pick_idx]
                    WHEN 3 THEN v_bucket_3[v_pick_idx]
                    ELSE        v_bucket_4[v_pick_idx]
                END;
                -- Remove player from bucket B
                IF v_bucket_b = 1 THEN
                    v_bucket_1 := v_bucket_1[1:v_pick_idx-1] || v_bucket_1[v_pick_idx+1:array_length(v_bucket_1,1)];
                ELSIF v_bucket_b = 2 THEN
                    v_bucket_2 := v_bucket_2[1:v_pick_idx-1] || v_bucket_2[v_pick_idx+1:array_length(v_bucket_2,1)];
                ELSIF v_bucket_b = 3 THEN
                    v_bucket_3 := v_bucket_3[1:v_pick_idx-1] || v_bucket_3[v_pick_idx+1:array_length(v_bucket_3,1)];
                ELSE
                    v_bucket_4 := v_bucket_4[1:v_pick_idx-1] || v_bucket_4[v_pick_idx+1:array_length(v_bucket_4,1)];
                END IF;

                -- Create team with both players
                v_team_num := v_team_num + 1;
                INSERT INTO public.tournament_teams (tournament_id, name, position)
                VALUES (p_tournament_id, 'Team ' || v_team_num, v_team_num)
                RETURNING id INTO v_team_id;
                v_teams_created := v_teams_created + 1;

                UPDATE public.tournament_players
                   SET team_id = v_team_id, updated_at = now()
                 WHERE tournament_id = p_tournament_id AND player_id = v_player_a;

                UPDATE public.tournament_players
                   SET team_id = v_team_id, updated_at = now()
                 WHERE tournament_id = p_tournament_id AND player_id = v_player_b;

                v_players_paired := v_players_paired + 2;
            END IF;
        END LOOP;
    END IF;

    RETURN QUERY SELECT v_teams_created, v_players_paired;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_auto_build_teams(uuid, text) TO authenticated;
