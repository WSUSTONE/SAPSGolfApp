-- =============================================================================
-- Skins games — layered on top of the per-hole scores already captured in
-- tournament_scores. A round can have N named skins games, each with an
-- admin-picked roster (e.g. a low-index pool and a high-index pool). This
-- migration is the data model + admin management + a read; the per-hole skins
-- MATH is computed in the app (@saps-golf/core computeSkins) from the round's
-- scores, so nothing here duplicates scoring.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.tournament_skins_games (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id uuid NOT NULL REFERENCES public.tournaments(id)       ON DELETE CASCADE,
  round_id      uuid NOT NULL REFERENCES public.tournament_rounds(id) ON DELETE CASCADE,
  name          text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.tournament_skins_game_players (
  game_id   uuid NOT NULL REFERENCES public.tournament_skins_games(id) ON DELETE CASCADE,
  player_id uuid NOT NULL REFERENCES public.players(id)                ON DELETE CASCADE,
  PRIMARY KEY (game_id, player_id)
);

CREATE INDEX IF NOT EXISTS idx_skins_games_round        ON public.tournament_skins_games(round_id);
CREATE INDEX IF NOT EXISTS idx_skins_game_players_game  ON public.tournament_skins_game_players(game_id);

ALTER TABLE public.tournament_skins_games        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_skins_game_players ENABLE ROW LEVEL SECURITY;

-- Readable by any authenticated user (players see the games + rosters); writes
-- go only through the SECURITY DEFINER admin RPCs below.
DROP POLICY IF EXISTS skins_games_read ON public.tournament_skins_games;
CREATE POLICY skins_games_read ON public.tournament_skins_games FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS skins_game_players_read ON public.tournament_skins_game_players;
CREATE POLICY skins_game_players_read ON public.tournament_skins_game_players FOR SELECT TO authenticated USING (true);


-- ── Admin helper ──────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public._skins_require_admin()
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
CREATE OR REPLACE FUNCTION public.admin_create_skins_game(
  p_tournament_id uuid,
  p_round_id      uuid,
  p_name          text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_id uuid;
BEGIN
  PERFORM public._skins_require_admin();
  IF COALESCE(btrim(p_name), '') = '' THEN RAISE EXCEPTION 'A game name is required'; END IF;
  INSERT INTO public.tournament_skins_games (tournament_id, round_id, name)
  VALUES (p_tournament_id, p_round_id, btrim(p_name))
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

-- ── Rename ────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.admin_rename_skins_game(p_game_id uuid, p_name text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public._skins_require_admin();
  IF COALESCE(btrim(p_name), '') = '' THEN RAISE EXCEPTION 'A game name is required'; END IF;
  UPDATE public.tournament_skins_games SET name = btrim(p_name), updated_at = now() WHERE id = p_game_id;
END;
$$;

-- ── Delete ────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.admin_delete_skins_game(p_game_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public._skins_require_admin();
  DELETE FROM public.tournament_skins_games WHERE id = p_game_id;
END;
$$;

-- ── Set roster (replace) ──────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.admin_set_skins_game_players(
  p_game_id    uuid,
  p_player_ids uuid[]
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_count integer;
BEGIN
  PERFORM public._skins_require_admin();
  IF NOT EXISTS (SELECT 1 FROM public.tournament_skins_games WHERE id = p_game_id) THEN
    RAISE EXCEPTION 'Skins game not found';
  END IF;

  DELETE FROM public.tournament_skins_game_players WHERE game_id = p_game_id;
  INSERT INTO public.tournament_skins_game_players (game_id, player_id)
  SELECT p_game_id, pid
    FROM unnest(COALESCE(p_player_ids, ARRAY[]::uuid[])) AS pid
   ON CONFLICT DO NOTHING;

  UPDATE public.tournament_skins_games SET updated_at = now() WHERE id = p_game_id;
  SELECT COUNT(*) INTO v_count FROM public.tournament_skins_game_players WHERE game_id = p_game_id;
  RETURN v_count;
END;
$$;

-- ── Read: games + rosters for a round ─────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.get_skins_games(p_round_id uuid)
RETURNS TABLE (
  id         uuid,
  name       text,
  player_ids uuid[]
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT g.id, g.name,
         COALESCE(ARRAY(
           SELECT gp.player_id FROM public.tournament_skins_game_players gp WHERE gp.game_id = g.id
         ), ARRAY[]::uuid[]) AS player_ids
  FROM public.tournament_skins_games g
  WHERE g.round_id = p_round_id
  ORDER BY g.created_at;
$$;

-- ── Read: the round's field + per-hole scores (general-purpose) ───────────────
-- Returns the round's field (players actually playing this round via playing
-- groups) with each player's team, course handicap + per-hole gross, plus the
-- round's played holes with par/stroke_index. This is a general per-round
-- scoring read — it drives the skins game, the individual gross/net leaderboard,
-- the live Best-3-of-4 leaderboard, and the random-draw side game. It does NOT
-- depend on any of those games existing. Course handicap uses the same USGA
-- formula as the scorecards: round(index*2*slope/113 + (rating-par)), FULL
-- handicap (no best-ball allowance).
DROP FUNCTION IF EXISTS public.get_round_skins_data(uuid);
CREATE OR REPLACE FUNCTION public.get_round_field_scores(p_round_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tournament_id uuid;
  v_course_id     uuid;
  v_tee_id        uuid;
  v_dt_slope      numeric;
  v_dt_rating     numeric;
  v_dt_par        numeric;
  v_played        int[];
  v_holes         jsonb;
  v_players       jsonb;
BEGIN
  SELECT r.tournament_id, COALESCE(r.course_id, t.course_id)
    INTO v_tournament_id, v_course_id
    FROM public.tournament_rounds r
    JOIN public.tournaments t ON t.id = r.tournament_id
   WHERE r.id = p_round_id;

  IF v_tournament_id IS NULL THEN
    RETURN jsonb_build_object('error', 'Round not found');
  END IF;

  -- Pick the tee with the most course_data rows for this course (par/SI are
  -- tee-independent, but course_data is stored per tee) and use it for holes
  -- and the default slope/rating/par fallback.
  SELECT cd.tee_id INTO v_tee_id
    FROM public.course_data cd
   WHERE cd.course_id = v_course_id
   GROUP BY cd.tee_id
   ORDER BY COUNT(*) DESC
   LIMIT 1;

  SELECT te.slope, te.rating, te.par_total
    INTO v_dt_slope, v_dt_rating, v_dt_par
    FROM public.tees te WHERE te.id = v_tee_id;

  -- Holes actually played in this round (distinct keys across all score rows);
  -- null when nobody has scored yet -> fall back to every hole on the tee.
  SELECT array_agg(DISTINCT k::int)
    INTO v_played
    FROM public.tournament_scores ts
   CROSS JOIN LATERAL jsonb_object_keys(ts.hole_scores) AS k
   WHERE ts.round_id = p_round_id
     AND ts.hole_scores IS NOT NULL
     AND jsonb_typeof(ts.hole_scores) = 'object';

  SELECT jsonb_agg(
           jsonb_build_object('hole_number', cd.hole_number, 'par', cd.par, 'stroke_index', cd.stroke_index)
           ORDER BY cd.hole_number
         )
    INTO v_holes
    FROM public.course_data cd
   WHERE cd.course_id = v_course_id
     AND cd.tee_id = v_tee_id
     AND (v_played IS NULL OR cd.hole_number = ANY(v_played));

  SELECT jsonb_agg(pl ORDER BY pl->>'player_name')
    INTO v_players
    FROM (
      SELECT DISTINCT ON (pgp.player_id)
        jsonb_build_object(
          'player_id',       pgp.player_id,
          'player_name',     p.name,
          'team_id',         pgp.team_id,
          'team_name',       tt.name,
          'handicap_index',  COALESCE(tp.index_override, p.handicap_index),
          'course_handicap', ROUND(
                               (COALESCE(tp.index_override, p.handicap_index, 0) * 2
                                 * COALESCE(t.slope, v_dt_slope, 113)) / 113.0
                               + (COALESCE(t.rating, v_dt_rating, 72) - COALESCE(t.par_total, v_dt_par, 72))
                             ),
          'hole_scores',     COALESCE(ts.hole_scores, '{}'::jsonb)
        ) AS pl,
        p.name AS player_name
      FROM public.tournament_playing_group_players pgp
      JOIN public.players p ON p.id = pgp.player_id
      LEFT JOIN public.tournament_teams tt ON tt.id = pgp.team_id
      LEFT JOIN public.tournament_players tp
        ON tp.tournament_id = v_tournament_id AND tp.player_id = pgp.player_id
      LEFT JOIN public.tees t ON t.id = tp.tee_id
      -- Pick the player's best score row for this round: prefer a populated
      -- hole_scores summary, then the row matching their current group, then the
      -- most recently touched. Robust to group regeneration / legacy rows.
      LEFT JOIN LATERAL (
        SELECT s.hole_scores
          FROM public.tournament_scores s
         WHERE s.round_id = p_round_id
           AND s.player_id = pgp.player_id
         ORDER BY (s.hole_scores IS NOT NULL AND s.hole_scores <> '{}'::jsonb) DESC,
                  (s.playing_group_id = pgp.group_id) DESC,
                  s.updated_at DESC NULLS LAST
         LIMIT 1
      ) ts ON true
      WHERE pgp.round_id = p_round_id
      ORDER BY pgp.player_id
    ) q;

  RETURN jsonb_build_object(
    'round_id',  p_round_id,
    'course_id', v_course_id,
    'holes',     COALESCE(v_holes, '[]'::jsonb),
    'players',   COALESCE(v_players, '[]'::jsonb)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_round_field_scores(uuid)                  TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_create_skins_game(uuid, uuid, text)     TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_rename_skins_game(uuid, text)           TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_skins_game(uuid)                 TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_skins_game_players(uuid, uuid[])    TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_skins_games(uuid)                         TO authenticated;
