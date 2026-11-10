-- =============================================================================
-- Extend admin_upsert_tournament_round to handle tournament_round_teams sync
-- inside the SECURITY DEFINER RPC (bypasses RLS on tournament_round_teams).
-- Adds optional p_team_ids uuid[] parameter; if NULL the team assignments are
-- left unchanged (preserves backward-compat for callers that don't pass it).
-- =============================================================================

DROP FUNCTION IF EXISTS public.admin_upsert_tournament_round(uuid, date, integer, uuid, text, uuid, integer, text);
DROP FUNCTION IF EXISTS public.admin_upsert_tournament_round(uuid, date, integer, uuid, text, uuid, integer, text, uuid[]);

CREATE OR REPLACE FUNCTION public.admin_upsert_tournament_round(
  p_tournament_id uuid,
  p_date          date,
  p_round_number  integer,
  p_round_id      uuid     DEFAULT NULL,
  p_name          text     DEFAULT NULL,
  p_course_id     uuid     DEFAULT NULL,
  p_num_holes     integer  DEFAULT NULL,
  p_status        text     DEFAULT 'scheduled',
  p_team_ids      uuid[]   DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin      boolean;
  v_round_id      uuid;
  v_has_name      boolean;
  v_has_course_id boolean;
  v_has_num_holes boolean;
  v_team_id       uuid;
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

  -- Insert or update the round record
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

  -- Sync team assignments when p_team_ids is explicitly provided
  IF p_team_ids IS NOT NULL THEN
    DELETE FROM public.tournament_round_teams WHERE round_id = v_round_id;

    FOREACH v_team_id IN ARRAY p_team_ids LOOP
      INSERT INTO public.tournament_round_teams (round_id, team_id)
      VALUES (v_round_id, v_team_id)
      ON CONFLICT (round_id, team_id) DO NOTHING;
    END LOOP;
  END IF;

  RETURN jsonb_build_object('success', true, 'id', v_round_id);

EXCEPTION WHEN others THEN
  RETURN jsonb_build_object('success', false, 'message', SQLERRM);
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_upsert_tournament_round(uuid, date, integer, uuid, text, uuid, integer, text, uuid[]) TO authenticated;
