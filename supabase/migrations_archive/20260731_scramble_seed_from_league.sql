-- =============================================================================
-- admin_seed_scramble_from_league: one-click roster + team build for a year-end
-- fun-week scramble tournament.
--
-- Field   = every player who is a team_player in the current active season.
-- Teams   = (1) the year-end Calcutta tournament's teams, recreated here for
--               their members who are in that league roster, then
--           (2) everyone left over, split into balanced 4-person teams by index
--               using a serpentine (snake) distribution so each team is a mix.
--
-- Rebuilds cleanly on re-run (clears this tournament's teams + assignments first;
-- players already rostered are kept). Sets ONLY roster + team assignments; does
-- not touch scoring, tee times, or the tournament's config flags.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.admin_seed_scramble_from_league(
  p_tournament_id          uuid,
  p_year_end_tournament_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin      boolean;
  v_season        uuid;
  v_rostered      integer := 0;
  v_ye_teams      integer := 0;
  v_snake_teams   integer := 0;
  v_pos           integer := 0;   -- running team position/order
  v_ye            record;
  v_new_team      uuid;
  v_members       uuid[];
  v_remaining     uuid[];
  v_n             integer;
  v_teams         integer;
  v_team_ids      uuid[] := ARRAY[]::uuid[];
  v_tid           uuid;
  k               integer;
  i               integer;
  v_round         integer;
  v_posin         integer;
  v_slot          integer;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.player_auth_mappings pam
      JOIN public.admins a ON a.player_id = pam.player_id
     WHERE pam.auth_user_id = auth.uid()
  ) INTO v_is_admin;
  IF NOT COALESCE(v_is_admin, false) THEN RAISE EXCEPTION 'Admin access required'; END IF;

  IF p_tournament_id IS NULL THEN RAISE EXCEPTION 'p_tournament_id is required'; END IF;

  -- Safety: never rebuild a DRAFT tournament's teams — that would destroy the
  -- drafted (Calcutta) teams. This must run on the fun-week scramble tournament,
  -- with the draft tournament only as the read-only source.
  IF p_year_end_tournament_id IS NOT NULL AND p_tournament_id = p_year_end_tournament_id THEN
    RAISE EXCEPTION 'The target and the year-end source cannot be the same tournament';
  END IF;
  IF EXISTS (SELECT 1 FROM public.tournaments WHERE id = p_tournament_id AND uses_draft = true) THEN
    RAISE EXCEPTION 'This tournament uses a draft; seeding would delete its drafted teams. Run this on the fun-week scramble tournament, with the draft as the source.';
  END IF;

  SELECT id INTO v_season FROM public.seasons WHERE is_active = true LIMIT 1;
  IF v_season IS NULL THEN RAISE EXCEPTION 'No active season'; END IF;

  -- 1) Roster: add every active-season team_player not already on the tournament.
  INSERT INTO public.tournament_players (tournament_id, player_id, is_active)
  SELECT DISTINCT p_tournament_id, tp.player_id, true
    FROM public.team_players tp
    JOIN public.teams t ON t.id = tp.team_id AND t.season_id = v_season
   WHERE NOT EXISTS (
     SELECT 1 FROM public.tournament_players ex
      WHERE ex.tournament_id = p_tournament_id AND ex.player_id = tp.player_id
   );

  SELECT COUNT(*) INTO v_rostered
    FROM public.tournament_players WHERE tournament_id = p_tournament_id;

  -- 2) Clear existing teams/assignments for a clean rebuild.
  UPDATE public.tournament_players SET team_id = NULL, updated_at = now()
   WHERE tournament_id = p_tournament_id;
  DELETE FROM public.tournament_teams WHERE tournament_id = p_tournament_id;

  -- 3) Recreate the year-end (Calcutta) teams for their rostered members.
  IF p_year_end_tournament_id IS NOT NULL THEN
    FOR v_ye IN
      SELECT tt.id, tt.name, tt.captain_id
        FROM public.tournament_teams tt
       WHERE tt.tournament_id = p_year_end_tournament_id
       ORDER BY tt.position NULLS LAST, tt.name
    LOOP
      -- members of this year-end team that are in our roster
      v_members := ARRAY(
        SELECT ytp.player_id
          FROM public.tournament_players ytp
          JOIN public.tournament_players ourp
            ON ourp.tournament_id = p_tournament_id AND ourp.player_id = ytp.player_id
         WHERE ytp.tournament_id = p_year_end_tournament_id
           AND ytp.team_id = v_ye.id
      );

      IF array_length(v_members, 1) IS NULL THEN CONTINUE; END IF;

      v_pos := v_pos + 1;
      INSERT INTO public.tournament_teams (tournament_id, name, captain_id, position)
      VALUES (
        p_tournament_id,
        v_ye.name,
        CASE WHEN v_ye.captain_id = ANY(v_members) THEN v_ye.captain_id ELSE NULL END,
        v_pos
      )
      RETURNING id INTO v_new_team;

      UPDATE public.tournament_players
         SET team_id = v_new_team, updated_at = now()
       WHERE tournament_id = p_tournament_id AND player_id = ANY(v_members);

      v_ye_teams := v_ye_teams + 1;
    END LOOP;
  END IF;

  -- 4) Balanced snake for everyone still unassigned, ordered by index (asc).
  v_remaining := ARRAY(
    SELECT tp.player_id
      FROM public.tournament_players tp
      JOIN public.players p ON p.id = tp.player_id
     WHERE tp.tournament_id = p_tournament_id
       AND tp.team_id IS NULL
       AND tp.is_active = true
     ORDER BY COALESCE(tp.index_override, p.index, 999) ASC, p.id
  );
  v_n := COALESCE(array_length(v_remaining, 1), 0);

  IF v_n > 0 THEN
    v_teams := CEIL(v_n::numeric / 4.0)::integer;   -- teams of at most 4

    FOR k IN 1..v_teams LOOP
      v_pos := v_pos + 1;
      INSERT INTO public.tournament_teams (tournament_id, name, position)
      VALUES (p_tournament_id, 'Team ' || v_pos, v_pos)
      RETURNING id INTO v_tid;
      v_team_ids := array_append(v_team_ids, v_tid);
    END LOOP;

    -- Serpentine: round 0 -> teams 1..T, round 1 -> teams T..1, etc.
    FOR i IN 1..v_n LOOP
      v_round := (i - 1) / v_teams;
      v_posin := (i - 1) % v_teams;
      IF v_round % 2 = 0 THEN v_slot := v_posin; ELSE v_slot := v_teams - 1 - v_posin; END IF;

      UPDATE public.tournament_players
         SET team_id = v_team_ids[v_slot + 1], updated_at = now()
       WHERE tournament_id = p_tournament_id AND player_id = v_remaining[i];
    END LOOP;

    v_snake_teams := v_teams;
  END IF;

  RETURN jsonb_build_object(
    'success',        true,
    'season_id',      v_season,
    'rostered',       v_rostered,
    'year_end_teams', v_ye_teams,
    'snake_teams',    v_snake_teams,
    'total_teams',    v_ye_teams + v_snake_teams,
    'snake_players',  v_n
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_seed_scramble_from_league(uuid, uuid) TO authenticated;
