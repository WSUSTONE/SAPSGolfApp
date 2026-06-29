-- =============================================================================
-- Fix zipper team builder: odd player out was the wrong player.
--
-- When a wave has an odd number of players the zipper loop iterates from the
-- end of v_high backward (v_high_idx = length + 1 - v_i), so v_high[1] is
-- always the element that is never reached. The solo-team code incorrectly
-- used v_high[array_length(v_high, 1)] (the last/highest element, already
-- paired with the first/lowest player). This left the median player unassigned
-- and duplicated the highest-handicap player across two teams.
--
-- Fix: use v_high[1] for the solo team — the first (lowest-handicap) element
-- of the high half, which is the true unmatched middle player.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.hr_build_teams_by_tee_time(
    p_tournament_id  uuid,
    p_date           date,
    p_threshold_time time  DEFAULT '16:00:00'::time,
    p_method         text  DEFAULT 'zipper',
    p_overwrite      boolean DEFAULT false,
    p_assignments    jsonb DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_round_1_id      uuid;
    v_round_2_id      uuid;
    v_round_1_number  integer;
    v_round_2_number  integer;
    v_max_round       integer;
    v_assignments     jsonb;
    v_rec             record;
    v_pool            uuid[];
    v_low             uuid[];
    v_high            uuid[];
    v_half            integer;
    v_count           integer;
    v_team_id         uuid;
    v_team_num        integer := 0;
    v_teams_created   integer := 0;
    v_players_assigned integer := 0;
    v_i               integer;
    v_high_idx        integer;
    v_team_round_ids  uuid[];
BEGIN
    PERFORM public._hr_require_admin();

    IF p_method NOT IN ('zipper') THEN
        RAISE EXCEPTION 'Unknown team-building method: %. Supported: zipper', p_method;
    END IF;

    -- Find or create session 1 round
    SELECT id, round_number INTO v_round_1_id, v_round_1_number
    FROM public.tournament_rounds
    WHERE tournament_id = p_tournament_id AND session_number = 1
    LIMIT 1;

    IF v_round_1_id IS NULL THEN
        SELECT COALESCE(MAX(round_number), 0) + 1 INTO v_max_round
        FROM public.tournament_rounds
        WHERE tournament_id = p_tournament_id;

        INSERT INTO public.tournament_rounds (
            tournament_id, round_number, session_number, date, num_holes
        ) VALUES (
            p_tournament_id, v_max_round, 1, p_date, 9
        )
        RETURNING id, round_number INTO v_round_1_id, v_round_1_number;
    END IF;

    -- Find or create session 2 round
    SELECT id, round_number INTO v_round_2_id, v_round_2_number
    FROM public.tournament_rounds
    WHERE tournament_id = p_tournament_id AND session_number = 2
    LIMIT 1;

    IF v_round_2_id IS NULL THEN
        SELECT COALESCE(MAX(round_number), 0) + 1 INTO v_max_round
        FROM public.tournament_rounds
        WHERE tournament_id = p_tournament_id;

        INSERT INTO public.tournament_rounds (
            tournament_id, round_number, session_number, date, num_holes
        ) VALUES (
            p_tournament_id, v_max_round, 2, p_date, 9
        )
        RETURNING id, round_number INTO v_round_2_id, v_round_2_number;
    END IF;

    -- Build explicit assignments from threshold if none were provided
    IF p_assignments IS NULL OR jsonb_array_length(p_assignments) = 0 THEN
        SELECT jsonb_agg(
            jsonb_build_object(
                'player_id', p.id,
                'session_number', CASE
                    WHEN pm.tee_time IS NULL OR pm.tee_time::time < p_threshold_time THEN 1
                    ELSE 2
                END
            )
        )
        INTO v_assignments
        FROM public.tournament_players tp
        JOIN public.players p ON p.id = tp.player_id
        LEFT JOIN LATERAL (
            SELECT pm.tee_time
            FROM public.player_matches pm
            JOIN public.matches m ON m.id = pm.match_id
            WHERE (pm.player_id = tp.player_id OR pm.opponent_id = tp.player_id)
              AND m.date = p_date
            ORDER BY pm.tee_time::time
            LIMIT 1
        ) pm ON true
        WHERE tp.tournament_id = p_tournament_id
          AND tp.is_active = true;
    ELSE
        v_assignments := p_assignments;
    END IF;

    v_players_assigned := COALESCE(jsonb_array_length(v_assignments), 0);

    IF p_overwrite THEN
        -- Wipe existing teams and assignments for this tournament
        DELETE FROM public.tournament_round_teams
        WHERE round_id IN (
            SELECT id FROM public.tournament_rounds WHERE tournament_id = p_tournament_id
        );

        UPDATE public.tournament_players
           SET team_id = NULL
         WHERE tournament_id = p_tournament_id;

        DELETE FROM public.tournament_teams
         WHERE tournament_id = p_tournament_id;
    END IF;

    -- Rebuild teams for each wave using the supplied or computed assignments
    FOR v_rec IN
        SELECT (elem->>'session_number')::integer AS session_number,
               CASE
                   WHEN (elem->>'session_number')::integer = 1 THEN v_round_1_id
                   WHEN (elem->>'session_number')::integer = 2 THEN v_round_2_id
                   ELSE NULL
               END AS round_id,
               array_agg((elem->>'player_id')::uuid ORDER BY (elem->>'player_id')::uuid) AS player_ids
        FROM jsonb_array_elements(v_assignments) AS elem
        GROUP BY (elem->>'session_number')::integer
    LOOP
        -- Zipper sort: low handicap to high handicap
        SELECT array_agg(p_id ORDER BY hcp ASC NULLS LAST)
          INTO v_pool
        FROM (
            SELECT tp.player_id AS p_id,
                   COALESCE(tp.index_override, pl.handicap_index) AS hcp
            FROM public.tournament_players tp
            JOIN public.players pl ON pl.id = tp.player_id
            WHERE tp.tournament_id = p_tournament_id
              AND tp.player_id = ANY(v_rec.player_ids)
        ) s;

        v_count := COALESCE(array_length(v_pool, 1), 0);
        IF v_count = 0 THEN
            CONTINUE;
        END IF;

        v_half := v_count / 2;
        v_low  := v_pool[1:v_half];
        v_high := v_pool[v_half + 1:v_count];

        v_team_round_ids := ARRAY[]::uuid[];

        -- Pair lowest-low with highest-high, second-lowest with second-highest, etc.
        FOR v_i IN 1..COALESCE(array_length(v_low, 1), 0) LOOP
            v_team_num := v_team_num + 1;

            INSERT INTO public.tournament_teams (tournament_id, name, position)
            VALUES (p_tournament_id, 'Team ' || v_team_num, v_team_num)
            RETURNING id INTO v_team_id;

            v_team_round_ids := array_append(v_team_round_ids, v_team_id);
            v_teams_created := v_teams_created + 1;

            -- Low player
            UPDATE public.tournament_players
               SET team_id    = v_team_id,
                   updated_at = now()
             WHERE tournament_id = p_tournament_id
               AND player_id = v_low[v_i];

            -- High partner: loop starts at top of high and works down,
            -- so v_high[1] is always the element left unpaired for odd counts.
            v_high_idx := array_length(v_high, 1) + 1 - v_i;
            IF v_high_idx >= 1 AND v_high_idx <= COALESCE(array_length(v_high, 1), 0) THEN
                UPDATE public.tournament_players
                   SET team_id    = v_team_id,
                       updated_at = now()
                 WHERE tournament_id = p_tournament_id
                   AND player_id = v_high[v_high_idx];
            END IF;
        END LOOP;

        -- Odd player out: v_high[1] is the unmatched middle-handicap player.
        -- (The loop consumed v_high[length], v_high[length-1], ... down to v_high[2];
        --  v_high[1] is always the remainder when high is one element longer than low.)
        IF COALESCE(array_length(v_high, 1), 0) > COALESCE(array_length(v_low, 1), 0) THEN
            v_team_num := v_team_num + 1;

            INSERT INTO public.tournament_teams (tournament_id, name, position)
            VALUES (p_tournament_id, 'Team ' || v_team_num, v_team_num)
            RETURNING id INTO v_team_id;

            v_team_round_ids := array_append(v_team_round_ids, v_team_id);
            v_teams_created := v_teams_created + 1;

            UPDATE public.tournament_players
               SET team_id    = v_team_id,
                   updated_at = now()
             WHERE tournament_id = p_tournament_id
               AND player_id = v_high[1];
        END IF;

        -- Assign every team created in this wave to the target round
        INSERT INTO public.tournament_round_teams (round_id, team_id)
        SELECT v_rec.round_id, tid
        FROM unnest(v_team_round_ids) AS tid
        ON CONFLICT (round_id, team_id) DO NOTHING;
    END LOOP;

    RETURN jsonb_build_object(
        'success',            true,
        'round_1_id',         v_round_1_id,
        'round_1_number',     v_round_1_number,
        'round_2_id',         v_round_2_id,
        'round_2_number',     v_round_2_number,
        'teams_created',      v_teams_created,
        'players_assigned',   v_players_assigned
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.hr_build_teams_by_tee_time(uuid, date, time, text, boolean, jsonb)
    TO authenticated;
