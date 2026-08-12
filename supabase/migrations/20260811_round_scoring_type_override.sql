-- =============================================================================
-- Per-round scoring type override.
--
-- Scoring type normally lives on the tournament and every round inherits it.
-- This adds an optional per-round override so one tournament can mix formats —
-- e.g. two team days (best_ball_2) plus an individual practice round (net/gross).
--
-- NULL  => inherit tournament.scoring_type (the default for every existing round)
-- value => this round is scored/entered/ranked as that type instead
--
-- The app resolves effectiveScoringType(round, tournament) = round.scoring_type
-- ?? tournament.scoring_type at every entry/leaderboard branch.
-- =============================================================================

ALTER TABLE public.tournament_rounds
  ADD COLUMN IF NOT EXISTS scoring_type text;

-- Extend admin_upsert_tournament_round with p_scoring_type (appended, optional).
DROP FUNCTION IF EXISTS public.admin_upsert_tournament_round(uuid, date, integer, uuid, text, uuid, integer, text, uuid[], jsonb);

CREATE OR REPLACE FUNCTION public.admin_upsert_tournament_round(
  p_tournament_id    uuid,
  p_date             date,
  p_round_number     integer,
  p_round_id         uuid     DEFAULT NULL,
  p_name             text     DEFAULT NULL,
  p_course_id        uuid     DEFAULT NULL,
  p_num_holes        integer  DEFAULT NULL,
  p_status           text     DEFAULT 'scheduled',
  p_team_ids         uuid[]   DEFAULT NULL,
  p_team_tee_times   jsonb    DEFAULT NULL,
  p_scoring_type     text     DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin              boolean;
  v_round_id              uuid;
  v_has_name              boolean;
  v_has_course_id         boolean;
  v_has_num_holes         boolean;
  v_has_scoring_type      boolean;
  v_has_round_team_time   boolean;
  v_team_id               uuid;
  v_team_tee_time_text    text;
  v_team_tee_time_value   time;
BEGIN
  SELECT EXISTS (
    SELECT 1
      FROM public.player_auth_mappings pam
      JOIN public.admins a ON a.player_id = pam.player_id
     WHERE pam.auth_user_id = auth.uid()
  ) INTO v_is_admin;

  IF NOT COALESCE(v_is_admin, false) THEN
    RETURN jsonb_build_object('success', false, 'message', 'Not authorized');
  END IF;

  IF p_tournament_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'Tournament ID is required');
  END IF;

  IF p_date IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'Round date is required');
  END IF;

  IF p_round_number IS NULL OR p_round_number < 1 THEN
    RETURN jsonb_build_object('success', false, 'message', 'Valid round number is required');
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'tournament_rounds' AND column_name = 'name'
  ) INTO v_has_name;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'tournament_rounds' AND column_name = 'course_id'
  ) INTO v_has_course_id;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'tournament_rounds' AND column_name = 'num_holes'
  ) INTO v_has_num_holes;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'tournament_rounds' AND column_name = 'scoring_type'
  ) INTO v_has_scoring_type;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'tournament_round_teams' AND column_name = 'tee_time'
  ) INTO v_has_round_team_time;

  IF p_round_id IS NULL THEN
    INSERT INTO public.tournament_rounds (tournament_id, date, round_number, status)
    VALUES (p_tournament_id, p_date, p_round_number, COALESCE(p_status, 'scheduled'))
    RETURNING id INTO v_round_id;
  ELSE
    UPDATE public.tournament_rounds
       SET date         = p_date,
           round_number = p_round_number,
           status       = COALESCE(p_status, status),
           updated_at   = now()
     WHERE id = p_round_id AND tournament_id = p_tournament_id
     RETURNING id INTO v_round_id;

    IF v_round_id IS NULL THEN
      RETURN jsonb_build_object('success', false, 'message', 'Round not found');
    END IF;
  END IF;

  IF v_has_name THEN
    UPDATE public.tournament_rounds
       SET name = NULLIF(btrim(COALESCE(p_name, '')), ''), updated_at = now()
     WHERE id = v_round_id;
  END IF;

  IF v_has_course_id THEN
    UPDATE public.tournament_rounds
       SET course_id = p_course_id, updated_at = now()
     WHERE id = v_round_id;
  END IF;

  IF v_has_num_holes AND p_num_holes IS NOT NULL THEN
    UPDATE public.tournament_rounds
       SET num_holes = p_num_holes, updated_at = now()
     WHERE id = v_round_id;
  END IF;

  -- Per-round scoring override. Empty/blank clears it (inherit the tournament).
  IF v_has_scoring_type THEN
    UPDATE public.tournament_rounds
       SET scoring_type = NULLIF(btrim(COALESCE(p_scoring_type, '')), ''), updated_at = now()
     WHERE id = v_round_id;
  END IF;

  IF p_team_ids IS NOT NULL THEN
    DELETE FROM public.tournament_round_teams WHERE round_id = v_round_id;

    FOREACH v_team_id IN ARRAY p_team_ids LOOP
      v_team_tee_time_text := NULL;
      v_team_tee_time_value := NULL;

      IF p_team_tee_times IS NOT NULL THEN
        SELECT elem->>'tee_time'
          INTO v_team_tee_time_text
          FROM jsonb_array_elements(p_team_tee_times) AS elem
         WHERE elem->>'team_id' = v_team_id::text
         LIMIT 1;

        IF v_team_tee_time_text IS NOT NULL AND btrim(v_team_tee_time_text) <> '' THEN
          v_team_tee_time_value := v_team_tee_time_text::time;
        END IF;
      END IF;

      IF v_has_round_team_time THEN
        INSERT INTO public.tournament_round_teams (round_id, team_id, tee_time)
        VALUES (v_round_id, v_team_id, v_team_tee_time_value)
        ON CONFLICT (round_id, team_id) DO UPDATE
          SET tee_time = EXCLUDED.tee_time;
      ELSE
        INSERT INTO public.tournament_round_teams (round_id, team_id)
        VALUES (v_round_id, v_team_id)
        ON CONFLICT (round_id, team_id) DO NOTHING;
      END IF;
    END LOOP;
  END IF;

  RETURN jsonb_build_object('success', true, 'id', v_round_id);

EXCEPTION WHEN others THEN
  RETURN jsonb_build_object('success', false, 'message', SQLERRM);
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_upsert_tournament_round(uuid, date, integer, uuid, text, uuid, integer, text, uuid[], jsonb, text) TO authenticated;
