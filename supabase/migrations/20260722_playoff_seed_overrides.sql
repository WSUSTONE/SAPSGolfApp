-- =============================================================================
-- Playoff seed overrides + conflict detection.
--
-- Seeds are derived from half-season ranks, but a team can place top-4 in BOTH
-- halves and occupy two slots (e.g. Gunderson: 1H #2 and 2H #2), leaving the
-- field short. This adds a per-slot admin override so a human can reassign the
-- freed slot, and augments get_playoff_bracket to (a) apply overrides and
-- (b) report seed conflicts so the UI can prompt for resolution.
--
-- Each of the 8 slots is keyed by (half, rank): half ∈ {first, second},
-- rank ∈ 1..4. Ranks 1-2 feed the championship bracket, 3-4 the consolation.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.playoff_seed_overrides (
  season_id uuid NOT NULL REFERENCES public.seasons(id) ON DELETE CASCADE,
  half      text NOT NULL CHECK (half IN ('first', 'second')),
  rank      integer NOT NULL CHECK (rank BETWEEN 1 AND 4),
  team_id   uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  PRIMARY KEY (season_id, half, rank)
);

ALTER TABLE public.playoff_seed_overrides ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS playoff_seed_overrides_read ON public.playoff_seed_overrides;
CREATE POLICY playoff_seed_overrides_read ON public.playoff_seed_overrides
  FOR SELECT TO authenticated USING (true);


-- ── Resolve one seed slot: admin override if present, else derived rank ───────

CREATE OR REPLACE FUNCTION public._playoff_seed(p_season uuid, p_half text, p_rank integer)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT o.team_id FROM public.playoff_seed_overrides o
      WHERE o.season_id = p_season AND o.half = p_half AND o.rank = p_rank),
    (SELECT v.team_id FROM public.team_leaderboard_view v
      WHERE v.season_id = p_season
        AND CASE WHEN p_half = 'first' THEN v.first_half_rank ELSE v.second_half_rank END = p_rank
      LIMIT 1)
  );
$$;

GRANT EXECUTE ON FUNCTION public._playoff_seed(uuid, text, integer) TO authenticated;


-- ── admin_set_playoff_seed: override (or clear) a slot's team ─────────────────
-- p_team_id NULL clears the override (reverting the slot to its derived rank).

CREATE OR REPLACE FUNCTION public.admin_set_playoff_seed(
  p_season_id uuid,
  p_half      text,
  p_rank      integer,
  p_team_id   uuid
)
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
  IF NOT COALESCE(v_is_admin, false) THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  IF p_half NOT IN ('first', 'second') THEN RAISE EXCEPTION 'half must be first or second'; END IF;
  IF p_rank < 1 OR p_rank > 4 THEN RAISE EXCEPTION 'rank must be 1-4'; END IF;

  IF p_team_id IS NULL THEN
    DELETE FROM public.playoff_seed_overrides
     WHERE season_id = p_season_id AND half = p_half AND rank = p_rank;
  ELSE
    INSERT INTO public.playoff_seed_overrides (season_id, half, rank, team_id)
    VALUES (p_season_id, p_half, p_rank, p_team_id)
    ON CONFLICT (season_id, half, rank) DO UPDATE SET team_id = EXCLUDED.team_id;
  END IF;

  RETURN jsonb_build_object('success', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_set_playoff_seed(uuid, text, integer, uuid) TO authenticated;


-- ── Redefine get_playoff_bracket: apply overrides + report seed conflicts ─────

CREATE OR REPLACE FUNCTION public.get_playoff_bracket(p_season_id uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_season uuid;
  v_w1     integer;
  v_w2     integer;
  c1 uuid; c2 uuid; c3 uuid; c4 uuid;   -- champ: 1H-1, 1H-2, 2H-1, 2H-2
  n1 uuid; n2 uuid; n3 uuid; n4 uuid;   -- cons:  1H-3, 1H-4, 2H-3, 2H-4
  semiA jsonb; semiB jsonb; semiC jsonb; semiD jsonb;
  finalCh jsonb; thirdCh jsonb; fifthCo jsonb; seventhCo jsonb;
  v_seeds     jsonb;
  v_conflicts jsonb;
BEGIN
  v_season := COALESCE(p_season_id, (SELECT id FROM public.seasons WHERE is_active = true LIMIT 1));
  IF v_season IS NULL THEN
    RETURN jsonb_build_object('exists', false, 'reason', 'No active season');
  END IF;

  SELECT playoff_start_week INTO v_w1 FROM public.seasons WHERE id = v_season;
  IF v_w1 IS NULL THEN
    RETURN jsonb_build_object('exists', false, 'reason', 'No playoff_start_week set for this season');
  END IF;
  v_w2 := v_w1 + 1;

  -- Resolve each slot (override wins over derived rank).
  c1 := public._playoff_seed(v_season, 'first', 1);
  c2 := public._playoff_seed(v_season, 'first', 2);
  c3 := public._playoff_seed(v_season, 'second', 1);
  c4 := public._playoff_seed(v_season, 'second', 2);
  n1 := public._playoff_seed(v_season, 'first', 3);
  n2 := public._playoff_seed(v_season, 'first', 4);
  n3 := public._playoff_seed(v_season, 'second', 3);
  n4 := public._playoff_seed(v_season, 'second', 4);

  -- All 8 seeds, with names + whether each slot is overridden.
  WITH slots(bracket, half, rnk, team_id) AS (
    VALUES
      ('championship','first',1,c1), ('championship','first',2,c2),
      ('championship','second',1,c3),('championship','second',2,c4),
      ('consolation','first',3,n1),  ('consolation','first',4,n2),
      ('consolation','second',3,n3), ('consolation','second',4,n4)
  )
  SELECT
    jsonb_agg(jsonb_build_object(
      'bracket', s.bracket, 'half', s.half, 'rank', s.rnk,
      'team_id', s.team_id, 'team_name', t.name,
      'is_override', EXISTS (SELECT 1 FROM public.playoff_seed_overrides o
                              WHERE o.season_id = v_season AND o.half = s.half AND o.rank = s.rnk)
    ) ORDER BY s.bracket, s.half, s.rnk),
    (SELECT jsonb_agg(jsonb_build_object('half', d.half, 'rank', d.rnk, 'team_id', d.team_id, 'team_name', dt.name)
                      ORDER BY d.half, d.rnk)
       FROM slots d LEFT JOIN public.teams dt ON dt.id = d.team_id
      WHERE d.team_id IN (
        SELECT team_id FROM slots WHERE team_id IS NOT NULL GROUP BY team_id HAVING count(*) > 1
      ))
  INTO v_seeds, v_conflicts
  FROM slots s LEFT JOIN public.teams t ON t.id = s.team_id;

  -- Week-1 semis: half winner vs other half's runner-up.
  semiA := public._playoff_matchup(v_season, v_w1, c1, c4);  -- 1H-1 vs 2H-2
  semiB := public._playoff_matchup(v_season, v_w1, c3, c2);  -- 2H-1 vs 1H-2
  semiC := public._playoff_matchup(v_season, v_w1, n1, n4);  -- 1H-3 vs 2H-4
  semiD := public._playoff_matchup(v_season, v_w1, n3, n2);  -- 2H-3 vs 1H-4

  -- Week-2 finals: winners play up, losers play for the lower placing.
  finalCh   := public._playoff_matchup(v_season, v_w2, (semiA->>'winner_team_id')::uuid, (semiB->>'winner_team_id')::uuid);
  thirdCh   := public._playoff_matchup(v_season, v_w2, (semiA->>'loser_team_id')::uuid,  (semiB->>'loser_team_id')::uuid);
  fifthCo   := public._playoff_matchup(v_season, v_w2, (semiC->>'winner_team_id')::uuid, (semiD->>'winner_team_id')::uuid);
  seventhCo := public._playoff_matchup(v_season, v_w2, (semiC->>'loser_team_id')::uuid,  (semiD->>'loser_team_id')::uuid);

  RETURN jsonb_build_object(
    'exists', true,
    'season_id', v_season,
    'week_one', v_w1,
    'week_two', v_w2,
    'seeds', COALESCE(v_seeds, '[]'::jsonb),
    'seed_conflicts', COALESCE(v_conflicts, '[]'::jsonb),
    'championship', jsonb_build_object(
      'semis', jsonb_build_array(
        semiA || jsonb_build_object('label', 'Semifinal 1', 'places_at_stake', '1-4'),
        semiB || jsonb_build_object('label', 'Semifinal 2', 'places_at_stake', '1-4')
      ),
      'final',       finalCh || jsonb_build_object('label', 'Championship', 'places_at_stake', '1st / 2nd'),
      'third_place', thirdCh || jsonb_build_object('label', 'Third Place',  'places_at_stake', '3rd / 4th')
    ),
    'consolation', jsonb_build_object(
      'semis', jsonb_build_array(
        semiC || jsonb_build_object('label', 'Semifinal 1', 'places_at_stake', '5-8'),
        semiD || jsonb_build_object('label', 'Semifinal 2', 'places_at_stake', '5-8')
      ),
      'fifth_place',   fifthCo   || jsonb_build_object('label', 'Fifth Place',   'places_at_stake', '5th / 6th'),
      'seventh_place', seventhCo || jsonb_build_object('label', 'Seventh Place', 'places_at_stake', '7th / 8th')
    )
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_playoff_bracket(uuid) TO authenticated;
