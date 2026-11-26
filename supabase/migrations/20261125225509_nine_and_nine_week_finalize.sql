-- 2027 "9 and 9" week finalize. Spec: docs/rules/saps-2027-nine-and-nine.md.
-- Mirrors packages/core/src/utils/nineAndNine/scoring.ts. Played matches get
-- match_points from the scoring flow (it has the per-hole strokes); finalize
-- fills solo / no-show / forfeit Game 1 points, ranks each division, and sets
-- weekly scores. Only runs on seasons with scoring_version = 'nine_and_nine'.

-- Points paid for a division place (1-based).
CREATE OR REPLACE FUNCTION public.nine_and_nine_place_points(p_place integer)
RETURNS numeric
LANGUAGE sql STABLE
SET search_path = public
AS $$
  SELECT GREATEST(
    public.league_setting_numeric(ARRAY['scoring','divisionMinPoints'], 0.5),
    public.league_setting_numeric(ARRAY['scoring','gameMaxPoints'], 9)
      - public.league_setting_numeric(ARRAY['scoring','divisionStepPoints'], 0.5) * (p_place - 1)
  );
$$;

GRANT EXECUTE ON FUNCTION public.nine_and_nine_place_points(integer) TO authenticated;


-- Finalizes one season week. Idempotent: running it again recomputes the same
-- values. Returns the number of entries finalized.
CREATE OR REPLACE FUNCTION public.finalize_nine_and_nine_week(
  p_season_id uuid,
  p_week_number integer
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_version   text;
  v_no_show   numeric := public.league_setting_numeric(ARRAY['scoring','noShowMatchPoints'], 5);
  v_missing   text;
  v_count     integer;
BEGIN
  IF NOT public.is_app_admin() THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT scoring_version INTO v_version FROM public.seasons WHERE id = p_season_id;
  IF v_version IS NULL THEN
    RAISE EXCEPTION 'Season % not found', p_season_id;
  END IF;
  IF v_version <> 'nine_and_nine' THEN
    RAISE EXCEPTION 'Season % uses % scoring; finalize only runs on nine_and_nine seasons', p_season_id, v_version
      USING ERRCODE = 'check_violation';
  END IF;

  -- Game 1 for entries that need no hole data.
  UPDATE public.player_round_entries e
     SET match_points = CASE
           WHEN e.status = 'forfeit' THEN 0
           WHEN e.status = 'solo'    THEN v_no_show
           WHEN o.status = 'forfeit' THEN v_no_show
           ELSE e.match_points
         END
    FROM public.player_round_entries e2
    LEFT JOIN public.player_round_entries o
      ON o.season_id = e2.season_id AND o.week_number = e2.week_number AND o.player_id = e2.opponent_id
   WHERE e.id = e2.id
     AND e.season_id = p_season_id
     AND e.week_number = p_week_number;

  -- Every entry that played needs a division, a net score, and Game 1 points.
  SELECT string_agg(p.name || ' (' ||
           concat_ws(', ',
             CASE WHEN e.division_id IS NULL THEN 'no division' END,
             CASE WHEN e.status <> 'forfeit' AND e.net_score IS NULL THEN 'no net score' END,
             CASE WHEN e.match_points IS NULL THEN 'no match points' END) || ')', '; ')
    INTO v_missing
    FROM public.player_round_entries e
    JOIN public.players p ON p.id = e.player_id
   WHERE e.season_id = p_season_id
     AND e.week_number = p_week_number
     AND (e.division_id IS NULL
          OR (e.status <> 'forfeit' AND e.net_score IS NULL)
          OR e.match_points IS NULL);
  IF v_missing IS NOT NULL THEN
    RAISE EXCEPTION 'Week % is not ready to finalize: %', p_week_number, v_missing
      USING ERRCODE = 'check_violation';
  END IF;

  -- Game 2: rank each division by net; ties share the pool of their places.
  WITH ranked AS (
    SELECT e.id, e.division_id, e.net_score,
           (rank() OVER (PARTITION BY e.division_id ORDER BY e.net_score))::integer AS place
      FROM public.player_round_entries e
     WHERE e.season_id = p_season_id
       AND e.week_number = p_week_number
       AND e.status <> 'forfeit'
  ),
  groups AS (
    SELECT division_id, place, count(*)::integer AS tied
      FROM ranked
     GROUP BY division_id, place
  ),
  shares AS (
    SELECT g.division_id, g.place,
           (SELECT sum(public.nine_and_nine_place_points(p))
              FROM generate_series(g.place, g.place + g.tied - 1) p) / g.tied AS share
      FROM groups g
  )
  UPDATE public.player_round_entries e
     SET division_place  = r.place,
         division_points = s.share
    FROM ranked r
    JOIN shares s ON s.division_id = r.division_id AND s.place = r.place
   WHERE e.id = r.id;

  UPDATE public.player_round_entries e
     SET division_place  = NULL,
         division_points = 0
   WHERE e.season_id = p_season_id
     AND e.week_number = p_week_number
     AND e.status = 'forfeit';

  UPDATE public.player_round_entries e
     SET weekly_score = e.match_points + e.division_points,
         finalized_at = now()
   WHERE e.season_id = p_season_id
     AND e.week_number = p_week_number;
  GET DIAGNOSTICS v_count = ROW_COUNT;

  RETURN v_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.finalize_nine_and_nine_week(uuid, integer) TO authenticated;


-- Team total per week: the best N weekly scores among the team's players.
CREATE OR REPLACE VIEW public.nine_and_nine_team_week_totals
WITH (security_invoker = true) AS
WITH scored AS (
  SELECT t.season_id, e.week_number, t.id AS team_id, e.player_id, e.weekly_score,
         row_number() OVER (PARTITION BY t.id, e.week_number ORDER BY e.weekly_score DESC NULLS LAST) AS rn
    FROM public.player_round_entries e
    JOIN public.team_players tp ON tp.player_id = e.player_id
    JOIN public.teams t ON t.id = tp.team_id AND t.season_id = e.season_id
   WHERE e.finalized_at IS NOT NULL
)
SELECT season_id, week_number, team_id,
       sum(weekly_score) FILTER (WHERE rn <= public.league_setting_int(ARRAY['scoring','teamBestN'], 4)) AS team_total,
       count(*) AS entries
  FROM scored
 GROUP BY season_id, week_number, team_id;

GRANT SELECT ON public.nine_and_nine_team_week_totals TO authenticated;
