-- =============================================================================
-- "Random Draw Teams" — a side game layered on top of the per-hole scores
-- already captured in tournament_scores for individual-format rounds. The
-- round's field is split into `team_size` handicap-sorted buckets (balanced,
-- sizes differ by at most 1, remainder going to the lowest-index buckets
-- first) and one player is randomly drawn per bucket per team. Buckets short
-- a player for a given team simply leave that team with an open ("ghost")
-- slot for that bucket rather than doubling up another bucket.
--
-- Like skins, this is data model + admin management + a read; the drafting
-- happens server-side (needs true randomness across the whole field) and the
-- scoring MATH (best_net / gross_sum / best_x_of_y_net) is computed in the
-- app (@saps-golf/core computeRandomDrawTeamScore) from the round's scores —
-- reusing the same get_round_field_scores read used by the skins game, since it
-- already returns exactly what's needed (course handicap + per-hole gross for
-- every player in the round's field).
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.tournament_random_draw_games (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id   uuid NOT NULL REFERENCES public.tournaments(id)       ON DELETE CASCADE,
  round_id        uuid NOT NULL REFERENCES public.tournament_rounds(id) ON DELETE CASCADE,
  name            text NOT NULL,
  team_size       smallint NOT NULL DEFAULT 3 CHECK (team_size BETWEEN 2 AND 8),
  scoring_mode    text NOT NULL DEFAULT 'best_net' CHECK (scoring_mode IN ('best_net', 'gross_sum', 'best_x_of_y_net')),
  best_of_count   smallint CHECK (best_of_count IS NULL OR best_of_count >= 1),
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT best_of_count_within_team_size CHECK (best_of_count IS NULL OR best_of_count <= team_size)
);

CREATE TABLE IF NOT EXISTS public.tournament_random_draw_teams (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id     uuid NOT NULL REFERENCES public.tournament_random_draw_games(id) ON DELETE CASCADE,
  team_index  smallint NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (game_id, team_index)
);

-- One row per filled (team, bucket) slot; an absent row = an open/ghost slot.
CREATE TABLE IF NOT EXISTS public.tournament_random_draw_team_players (
  team_id       uuid NOT NULL REFERENCES public.tournament_random_draw_teams(id) ON DELETE CASCADE,
  bucket_index  smallint NOT NULL,
  player_id     uuid REFERENCES public.players(id) ON DELETE SET NULL,
  PRIMARY KEY (team_id, bucket_index)
);

CREATE INDEX IF NOT EXISTS idx_random_draw_games_round        ON public.tournament_random_draw_games(round_id);
CREATE INDEX IF NOT EXISTS idx_random_draw_teams_game         ON public.tournament_random_draw_teams(game_id);
CREATE INDEX IF NOT EXISTS idx_random_draw_team_players_team  ON public.tournament_random_draw_team_players(team_id);

ALTER TABLE public.tournament_random_draw_games        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_random_draw_teams        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_random_draw_team_players  ENABLE ROW LEVEL SECURITY;

-- Readable by any authenticated user (players see the games + teams); writes
-- go only through the SECURITY DEFINER admin RPCs below.
DROP POLICY IF EXISTS random_draw_games_read ON public.tournament_random_draw_games;
CREATE POLICY random_draw_games_read ON public.tournament_random_draw_games FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS random_draw_teams_read ON public.tournament_random_draw_teams;
CREATE POLICY random_draw_teams_read ON public.tournament_random_draw_teams FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS random_draw_team_players_read ON public.tournament_random_draw_team_players;
CREATE POLICY random_draw_team_players_read ON public.tournament_random_draw_team_players FOR SELECT TO authenticated USING (true);


-- ── Admin helper ──────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public._random_draw_require_admin()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.player_auth_mappings pam
      JOIN public.admins a ON a.player_id = pam.player_id
     WHERE pam.auth_user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;
END;
$$;


-- ── Create ────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.admin_create_random_draw_game(
  p_tournament_id  uuid,
  p_round_id       uuid,
  p_name           text,
  p_team_size      smallint DEFAULT 3,
  p_scoring_mode   text     DEFAULT 'best_net',
  p_best_of_count  smallint DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_id uuid;
BEGIN
  PERFORM public._random_draw_require_admin();
  IF COALESCE(btrim(p_name), '') = '' THEN RAISE EXCEPTION 'A game name is required'; END IF;
  INSERT INTO public.tournament_random_draw_games (tournament_id, round_id, name, team_size, scoring_mode, best_of_count)
  VALUES (p_tournament_id, p_round_id, btrim(p_name), COALESCE(p_team_size, 3), COALESCE(p_scoring_mode, 'best_net'), p_best_of_count)
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

-- ── Update settings (renaming, team size, scoring mode) ────────────────────────
-- If team_size changes, existing teams are wiped since bucket boundaries no
-- longer apply — the admin must re-generate.
CREATE OR REPLACE FUNCTION public.admin_update_random_draw_game(
  p_game_id        uuid,
  p_name           text     DEFAULT NULL,
  p_team_size      smallint DEFAULT NULL,
  p_scoring_mode   text     DEFAULT NULL,
  p_best_of_count  smallint DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_old_team_size smallint;
BEGIN
  PERFORM public._random_draw_require_admin();

  SELECT team_size INTO v_old_team_size FROM public.tournament_random_draw_games WHERE id = p_game_id;
  IF v_old_team_size IS NULL THEN RAISE EXCEPTION 'Random draw game not found'; END IF;

  UPDATE public.tournament_random_draw_games
     SET name          = COALESCE(btrim(p_name), name),
         team_size     = COALESCE(p_team_size, team_size),
         scoring_mode  = COALESCE(p_scoring_mode, scoring_mode),
         best_of_count = CASE WHEN p_team_size IS NOT NULL THEN p_best_of_count ELSE COALESCE(p_best_of_count, best_of_count) END,
         updated_at    = now()
   WHERE id = p_game_id;

  IF p_team_size IS NOT NULL AND p_team_size <> v_old_team_size THEN
    DELETE FROM public.tournament_random_draw_teams WHERE game_id = p_game_id;
  END IF;
END;
$$;

-- ── Delete ────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.admin_delete_random_draw_game(p_game_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public._random_draw_require_admin();
  DELETE FROM public.tournament_random_draw_games WHERE id = p_game_id;
END;
$$;

-- ── Generate (or regenerate) teams ─────────────────────────────────────────────
-- Draws the round's field (via playing groups, same field source as skins),
-- sorts by handicap index ascending, splits into `team_size` balanced buckets
-- (remainder assigned to the lowest-index buckets first), then randomly
-- shuffles each bucket and assigns its members across teams — one slot per
-- team per bucket. The number of teams equals the largest bucket's size.
-- When a bucket is short, the resulting ghost (open) slots are spread as
-- evenly as possible across teams (each team's ghost count kept within 1 of
-- every other team's) rather than always shorting the same team(s).
CREATE OR REPLACE FUNCTION public.admin_generate_random_draw_teams(p_game_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_round_id       uuid;
  v_tournament_id  uuid;
  v_team_size      int;
  v_player_ids     uuid[];
  v_n              int;
  v_base           int;
  v_remainder      int;
  v_team_count     int;
  v_cursor         int := 1;
  v_bucket_size    int;
  v_bucket_slice   uuid[];
  v_shuffled       uuid[];
  v_team_id        uuid;
  v_ghost_count    int[];
  v_order_teams    int[];
  v_ghost_teams    int[];
  v_receive_teams  int[];
  v_deficit        int;
  b                int;
  j                int;
BEGIN
  PERFORM public._random_draw_require_admin();

  SELECT round_id, team_size INTO v_round_id, v_team_size
    FROM public.tournament_random_draw_games WHERE id = p_game_id;
  IF v_round_id IS NULL THEN
    RAISE EXCEPTION 'Random draw game not found';
  END IF;

  SELECT tournament_id INTO v_tournament_id FROM public.tournament_rounds WHERE id = v_round_id;

  SELECT array_agg(pgp.player_id ORDER BY COALESCE(tp.index_override, p.handicap_index, 0) ASC, p.name ASC)
    INTO v_player_ids
    FROM public.tournament_playing_group_players pgp
    JOIN public.players p ON p.id = pgp.player_id
    LEFT JOIN public.tournament_players tp
      ON tp.tournament_id = v_tournament_id AND tp.player_id = pgp.player_id
   WHERE pgp.round_id = v_round_id;

  v_n := COALESCE(array_length(v_player_ids, 1), 0);
  IF v_n = 0 THEN
    RAISE EXCEPTION 'No players found for this round (generate playing groups first)';
  END IF;

  v_base := v_n / v_team_size;
  v_remainder := v_n % v_team_size;
  v_team_count := v_base + (CASE WHEN v_remainder > 0 THEN 1 ELSE 0 END);

  -- Wipe any previous generation for this game.
  DELETE FROM public.tournament_random_draw_teams WHERE game_id = p_game_id;

  FOR j IN 0..v_team_count - 1 LOOP
    INSERT INTO public.tournament_random_draw_teams (game_id, team_index) VALUES (p_game_id, j);
  END LOOP;

  -- Tracks how many ghost (open) slots each team has accumulated so far, so
  -- a short bucket doesn't always leave the same team(s) short.
  v_ghost_count := array_fill(0, ARRAY[v_team_count]);

  FOR b IN 0..v_team_size - 1 LOOP
    v_bucket_size := v_base + (CASE WHEN b < v_remainder THEN 1 ELSE 0 END);
    v_bucket_slice := v_player_ids[v_cursor : v_cursor + v_bucket_size - 1];
    v_cursor := v_cursor + v_bucket_size;
    v_deficit := v_team_count - v_bucket_size;

    -- Rank teams by their current ghost count ascending (random tiebreak);
    -- the `v_deficit` teams with the fewest ghosts so far take this bucket's
    -- ghost slot(s), and the remaining teams receive a real player.
    SELECT array_agg(gs ORDER BY v_ghost_count[gs + 1] ASC, random())
      INTO v_order_teams
      FROM generate_series(0, v_team_count - 1) AS gs;

    v_ghost_teams   := v_order_teams[1 : v_deficit];
    v_receive_teams := v_order_teams[v_deficit + 1 : v_team_count];

    IF v_bucket_size > 0 THEN
      SELECT array_agg(x ORDER BY random()) INTO v_shuffled FROM unnest(v_bucket_slice) AS x;

      FOR j IN 1..v_bucket_size LOOP
        SELECT id INTO v_team_id FROM public.tournament_random_draw_teams
         WHERE game_id = p_game_id AND team_index = v_receive_teams[j];
        INSERT INTO public.tournament_random_draw_team_players (team_id, bucket_index, player_id)
        VALUES (v_team_id, b, v_shuffled[j]);
      END LOOP;
    END IF;

    IF v_deficit > 0 THEN
      FOR j IN 1..v_deficit LOOP
        v_ghost_count[v_ghost_teams[j] + 1] := v_ghost_count[v_ghost_teams[j] + 1] + 1;
      END LOOP;
    END IF;
  END LOOP;

  UPDATE public.tournament_random_draw_games SET updated_at = now() WHERE id = p_game_id;
END;
$$;

-- ── Manually assign/clear a slot (used for admin-picked ghost stand-ins,
-- and for manual overrides of the random draft) ────────────────────────────────
CREATE OR REPLACE FUNCTION public.admin_set_random_draw_slot_player(
  p_team_id      uuid,
  p_bucket_index smallint,
  p_player_id    uuid DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public._random_draw_require_admin();
  IF NOT EXISTS (SELECT 1 FROM public.tournament_random_draw_teams WHERE id = p_team_id) THEN
    RAISE EXCEPTION 'Team not found';
  END IF;

  IF p_player_id IS NULL THEN
    DELETE FROM public.tournament_random_draw_team_players
     WHERE team_id = p_team_id AND bucket_index = p_bucket_index;
  ELSE
    INSERT INTO public.tournament_random_draw_team_players (team_id, bucket_index, player_id)
    VALUES (p_team_id, p_bucket_index, p_player_id)
    ON CONFLICT (team_id, bucket_index) DO UPDATE SET player_id = EXCLUDED.player_id;
  END IF;
END;
$$;

-- ── Read: games for a round ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.get_random_draw_games(p_round_id uuid)
RETURNS TABLE (
  id             uuid,
  name           text,
  team_size      smallint,
  scoring_mode   text,
  best_of_count  smallint,
  created_at     timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT g.id, g.name, g.team_size, g.scoring_mode, g.best_of_count, g.created_at
    FROM public.tournament_random_draw_games g
   WHERE g.round_id = p_round_id
   ORDER BY g.created_at;
$$;

-- ── Read: teams + slots (with player name/handicap) for one game ───────────────
-- Every team always returns exactly `team_size` slots — a slot with a null
-- player_id/player_name is an open ("ghost") slot.
CREATE OR REPLACE FUNCTION public.get_random_draw_teams(p_game_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(jsonb_agg(team_obj ORDER BY (team_obj->>'team_index')::int), '[]'::jsonb)
  FROM (
    SELECT jsonb_build_object(
      'team_id', t.id,
      'team_index', t.team_index,
      'slots', COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'bucket_index', bi,
          'player_id', tp.player_id,
          'player_name', p.name,
          'handicap_index', COALESCE(tpl.index_override, p.handicap_index)
        ) ORDER BY bi)
        FROM generate_series(0, g.team_size - 1) AS bi
        LEFT JOIN public.tournament_random_draw_team_players tp
          ON tp.team_id = t.id AND tp.bucket_index = bi
        LEFT JOIN public.players p ON p.id = tp.player_id
        LEFT JOIN public.tournament_players tpl
          ON tpl.tournament_id = g.tournament_id AND tpl.player_id = tp.player_id
      ), '[]'::jsonb)
    ) AS team_obj
    FROM public.tournament_random_draw_teams t
    JOIN public.tournament_random_draw_games g ON g.id = t.game_id
   WHERE t.game_id = p_game_id
  ) q;
$$;

GRANT EXECUTE ON FUNCTION public.admin_create_random_draw_game(uuid, uuid, text, smallint, text, smallint) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_random_draw_game(uuid, text, smallint, text, smallint)       TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_random_draw_game(uuid)                                       TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_generate_random_draw_teams(uuid)                                    TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_random_draw_slot_player(uuid, smallint, uuid)                   TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_random_draw_games(uuid)                                               TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_random_draw_teams(uuid)                                               TO authenticated;
