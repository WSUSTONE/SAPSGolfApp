-- =============================================================================
-- Non-playoff best-ball matchups (playoff weeks).
--
-- Teams that miss the 8-team playoff bracket play 2-man net best ball during the
-- playoff weeks. Each 6-player team splits into 3 pairs by lineup position:
--   Week 1 (playoff_start_week):     (1&6) (2&5) (3&4)
--   Week 2 (playoff_start_week + 1):  (1&4) (2&5) (3&6)
-- A pair plays the opposing team's same pair (all 4 in one tee time). Pairings
-- are derived live from team_players.position — only the team-vs-team matchup
-- (who plays whom each week) is stored, scheduled by an admin.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.best_ball_matchups (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id    uuid NOT NULL REFERENCES public.seasons(id) ON DELETE CASCADE,
  week_number  integer NOT NULL,
  home_team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  away_team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  created_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT best_ball_matchups_distinct_teams CHECK (home_team_id <> away_team_id),
  UNIQUE (season_id, week_number, home_team_id),
  UNIQUE (season_id, week_number, away_team_id)
);

ALTER TABLE public.best_ball_matchups ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS best_ball_matchups_read ON public.best_ball_matchups;
CREATE POLICY best_ball_matchups_read ON public.best_ball_matchups
  FOR SELECT TO authenticated USING (true);


-- ── A team's 3 best-ball pairs for a pairing set (1 = wk1, 2 = wk2) ───────────

CREATE OR REPLACE FUNCTION public._best_ball_pairs(p_team_id uuid, p_set integer)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH pairdef(slot, pa, pb) AS (
    VALUES
      (1, 1, CASE WHEN p_set = 1 THEN 6 ELSE 4 END),
      (2, 2, 5),
      (3, 3, CASE WHEN p_set = 1 THEN 4 ELSE 6 END)
  ),
  roster AS (
    SELECT tp.position AS pos, p.id AS player_id, p.name
      FROM public.team_players tp
      JOIN public.players p ON p.id = tp.player_id
     WHERE tp.team_id = p_team_id
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'slot',  d.slot,
           'label', d.pa || ' & ' || d.pb,
           'players', jsonb_build_array(
             jsonb_build_object('position', d.pa, 'player_id', ra.player_id, 'name', ra.name),
             jsonb_build_object('position', d.pb, 'player_id', rb.player_id, 'name', rb.name)
           )
         ) ORDER BY d.slot), '[]'::jsonb)
    FROM pairdef d
    LEFT JOIN roster ra ON ra.pos = d.pa
    LEFT JOIN roster rb ON rb.pos = d.pb;
$$;

GRANT EXECUTE ON FUNCTION public._best_ball_pairs(uuid, integer) TO authenticated;


-- ── admin_create / admin_delete a best-ball matchup ───────────────────────────

CREATE OR REPLACE FUNCTION public.admin_create_best_ball_matchup(
  p_season_id uuid,
  p_week      integer,
  p_home_team uuid,
  p_away_team uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean;
  v_id       uuid;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.player_auth_mappings pam
     WHERE pam.auth_user_id = auth.uid() AND public.is_admin(pam.player_id)
  ) INTO v_is_admin;
  IF NOT COALESCE(v_is_admin, false) THEN RAISE EXCEPTION 'Admin access required'; END IF;

  IF p_home_team = p_away_team THEN RAISE EXCEPTION 'A team cannot play itself'; END IF;

  INSERT INTO public.best_ball_matchups (season_id, week_number, home_team_id, away_team_id)
  VALUES (p_season_id, p_week, p_home_team, p_away_team)
  RETURNING id INTO v_id;

  RETURN jsonb_build_object('success', true, 'id', v_id);
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_create_best_ball_matchup(uuid, integer, uuid, uuid) TO authenticated;


CREATE OR REPLACE FUNCTION public.admin_delete_best_ball_matchup(p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.player_auth_mappings pam
     WHERE pam.auth_user_id = auth.uid() AND public.is_admin(pam.player_id)
  ) INTO v_is_admin;
  IF NOT COALESCE(v_is_admin, false) THEN RAISE EXCEPTION 'Admin access required'; END IF;

  DELETE FROM public.best_ball_matchups WHERE id = p_id;
  RETURN jsonb_build_object('success', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_delete_best_ball_matchup(uuid) TO authenticated;


-- ── Best-ball week: scheduled matchups (with derived pairs) + eligible teams ──

CREATE OR REPLACE FUNCTION public.get_best_ball_matchups(
  p_season_id uuid DEFAULT NULL,
  p_week      integer DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_season uuid;
  v_w1     integer;
  v_week   integer;
  v_set    integer;
  v_seeded uuid[];
  v_matchups jsonb;
  v_eligible jsonb;
BEGIN
  v_season := COALESCE(p_season_id, (SELECT id FROM public.seasons WHERE is_active = true LIMIT 1));
  IF v_season IS NULL THEN RETURN jsonb_build_object('exists', false, 'reason', 'No active season'); END IF;

  SELECT playoff_start_week INTO v_w1 FROM public.seasons WHERE id = v_season;
  IF v_w1 IS NULL THEN
    RETURN jsonb_build_object('exists', false, 'reason', 'No playoff_start_week set for this season');
  END IF;

  v_week := COALESCE(p_week, v_w1);
  v_set  := CASE WHEN v_week <= v_w1 THEN 1 ELSE 2 END;

  -- The 8 seeded (playoff) teams are excluded from best ball.
  v_seeded := ARRAY[
    public._playoff_seed(v_season, 'first', 1),  public._playoff_seed(v_season, 'first', 2),
    public._playoff_seed(v_season, 'second', 1), public._playoff_seed(v_season, 'second', 2),
    public._playoff_seed(v_season, 'first', 3),  public._playoff_seed(v_season, 'first', 4),
    public._playoff_seed(v_season, 'second', 3), public._playoff_seed(v_season, 'second', 4)
  ];

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'id', bm.id,
           'home_team_id', bm.home_team_id, 'home_team_name', ht.name,
           'home_pairs', public._best_ball_pairs(bm.home_team_id, v_set),
           'away_team_id', bm.away_team_id, 'away_team_name', at.name,
           'away_pairs', public._best_ball_pairs(bm.away_team_id, v_set)
         ) ORDER BY ht.name), '[]'::jsonb)
    INTO v_matchups
    FROM public.best_ball_matchups bm
    JOIN public.teams ht ON ht.id = bm.home_team_id
    JOIN public.teams at ON at.id = bm.away_team_id
   WHERE bm.season_id = v_season AND bm.week_number = v_week;

  -- Non-playoff teams not yet scheduled this week (for the admin scheduler).
  SELECT COALESCE(jsonb_agg(jsonb_build_object('team_id', v.team_id, 'team_name', v.team_name)
                            ORDER BY v.team_name), '[]'::jsonb)
    INTO v_eligible
    FROM public.team_leaderboard_view v
   WHERE v.season_id = v_season
     AND v.team_id <> ALL (array_remove(v_seeded, NULL))
     AND NOT EXISTS (
       SELECT 1 FROM public.best_ball_matchups bm
        WHERE bm.season_id = v_season AND bm.week_number = v_week
          AND (bm.home_team_id = v.team_id OR bm.away_team_id = v.team_id)
     );

  RETURN jsonb_build_object(
    'exists', true,
    'season_id', v_season,
    'week', v_week,
    'week_one', v_w1,
    'week_two', v_w1 + 1,
    'pairing_set', v_set,
    'pairing_label', CASE WHEN v_set = 1 THEN '1&6 · 2&5 · 3&4' ELSE '1&4 · 2&5 · 3&6' END,
    'matchups', v_matchups,
    'eligible_teams', v_eligible
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_best_ball_matchups(uuid, integer) TO authenticated;
