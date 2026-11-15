-- Migration: Fix randomize_team_order for champion-aware drafts
-- Date: 2026-03-20
--
-- Why:
-- - Draft turn order is determined by teams.created_at in draft logic.
-- - Existing team-name-only randomization does not change actual draft order.
-- - Champion drafts include one extra locked team that should remain last.

CREATE OR REPLACE FUNCTION public.randomize_team_order(
  p_season_id uuid
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_draft_id uuid;
  v_draft_status text;
  v_drafting_team_count integer;
  v_total_teams integer;
  v_locked_team_id uuid;
  v_shuffled_count integer;
BEGIN
  -- Find the latest draft for this season (if any)
  SELECT d.id, d.status, d.team_count
  INTO v_draft_id, v_draft_status, v_drafting_team_count
  FROM public.drafts d
  WHERE d.season_id = p_season_id
  ORDER BY d.created_at DESC, d.id DESC
  LIMIT 1;

  -- Only allow shuffle while scheduled (before draft starts)
  IF v_draft_id IS NOT NULL AND v_draft_status <> 'scheduled' THEN
    RETURN json_build_object(
      'success', false,
      'error', 'Can only shuffle teams while draft is scheduled'
    );
  END IF;

  SELECT COUNT(*)
  INTO v_total_teams
  FROM public.teams t
  WHERE t.season_id = p_season_id;

  IF v_total_teams = 0 THEN
    RETURN json_build_object('success', false, 'error', 'No teams found for season');
  END IF;

  -- Champion mode: total teams is one greater than drafting team count.
  -- Keep the newest-created team locked in last position.
  IF v_draft_id IS NOT NULL
     AND v_drafting_team_count IS NOT NULL
     AND v_total_teams = v_drafting_team_count + 1 THEN
    SELECT t.id
    INTO v_locked_team_id
    FROM public.teams t
    WHERE t.season_id = p_season_id
    ORDER BY t.created_at DESC, t.id DESC
    LIMIT 1;
  END IF;

  WITH teams_to_shuffle AS (
    SELECT
      t.id,
      ROW_NUMBER() OVER (ORDER BY random()) AS randomized_pos,
      COALESCE(
        NULLIF(regexp_replace(trim(p.name), '^.*\\s', ''), ''),
        NULLIF(trim(p.name), '')
      ) AS captain_last_name
    FROM public.teams t
    LEFT JOIN public.draft_picks dp
      ON dp.draft_id = v_draft_id
      AND dp.team_id = t.id
      AND dp.position_bucket = 1
    LEFT JOIN public.players p
      ON p.id = dp.player_id
    WHERE t.season_id = p_season_id
      AND (v_locked_team_id IS NULL OR t.id <> v_locked_team_id)
  ),
  updated AS (
    UPDATE public.teams t
    SET
      name = COALESCE(teams_to_shuffle.captain_last_name, 'Captain TBD'),
      created_at = NOW() + make_interval(secs => teams_to_shuffle.randomized_pos)
    FROM teams_to_shuffle
    WHERE t.id = teams_to_shuffle.id
    RETURNING t.id
  )
  SELECT COUNT(*) INTO v_shuffled_count FROM updated;

  -- Ensure locked champion team remains last in created_at order
  IF v_locked_team_id IS NOT NULL THEN
    UPDATE public.teams
    SET created_at = NOW() + make_interval(secs => v_shuffled_count + 1)
    WHERE id = v_locked_team_id;
  END IF;

  RETURN json_build_object(
    'success', true,
    'team_count', v_shuffled_count
  );

EXCEPTION WHEN OTHERS THEN
  RETURN json_build_object('success', false, 'error', SQLERRM);
END;
$$;

GRANT EXECUTE ON FUNCTION public.randomize_team_order(uuid)
  TO authenticated;
