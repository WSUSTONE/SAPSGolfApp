-- =============================================================================
-- Admin RPCs for tournament round management
-- =============================================================================

DROP FUNCTION IF EXISTS public.admin_upsert_tournament_round(uuid, date, integer, uuid, text, uuid, integer, text);
DROP FUNCTION IF EXISTS public.admin_delete_tournament_round(uuid, uuid);

CREATE OR REPLACE FUNCTION public.admin_upsert_tournament_round(
  p_tournament_id uuid,
  p_date date,
  p_round_number integer,
  p_round_id uuid DEFAULT NULL,
  p_name text DEFAULT NULL,
  p_course_id uuid DEFAULT NULL,
  p_num_holes integer DEFAULT NULL,
  p_status text DEFAULT 'scheduled'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean;
  v_round_id uuid;
  v_has_name boolean;
  v_has_course_id boolean;
  v_has_num_holes boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1
      FROM public.player_auth_mappings pam
      JOIN public.admins a ON a.player_id = pam.player_id
     WHERE pam.auth_user_id = auth.uid()
  ) INTO v_is_admin;

  IF NOT COALESCE(v_is_admin, false) THEN
    RETURN jsonb_build_object(
      'success', false,
      'message', 'Not authorized'
    );
  END IF;

  IF p_tournament_id IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'message', 'Tournament ID is required'
    );
  END IF;

  IF p_date IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'message', 'Round date is required'
    );
  END IF;

  IF p_round_number IS NULL OR p_round_number < 1 THEN
    RETURN jsonb_build_object(
      'success', false,
      'message', 'Valid round number is required'
    );
  END IF;

  SELECT EXISTS (
    SELECT 1
      FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name = 'tournament_rounds'
       AND column_name = 'name'
  ) INTO v_has_name;

  SELECT EXISTS (
    SELECT 1
      FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name = 'tournament_rounds'
       AND column_name = 'course_id'
  ) INTO v_has_course_id;

  SELECT EXISTS (
    SELECT 1
      FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name = 'tournament_rounds'
       AND column_name = 'num_holes'
  ) INTO v_has_num_holes;

  IF p_round_id IS NULL THEN
    INSERT INTO public.tournament_rounds (
      tournament_id,
      date,
      round_number,
      status
    ) VALUES (
      p_tournament_id,
      p_date,
      p_round_number,
      COALESCE(p_status, 'scheduled')
    )
    RETURNING id INTO v_round_id;
  ELSE
    UPDATE public.tournament_rounds
       SET date = p_date,
           round_number = p_round_number,
           status = COALESCE(p_status, status),
           updated_at = now()
     WHERE id = p_round_id
       AND tournament_id = p_tournament_id
     RETURNING id INTO v_round_id;

    IF v_round_id IS NULL THEN
      RETURN jsonb_build_object(
        'success', false,
        'message', 'Round not found'
      );
    END IF;
  END IF;

  IF v_has_name THEN
    UPDATE public.tournament_rounds
       SET name = NULLIF(btrim(COALESCE(p_name, '')), ''),
           updated_at = now()
     WHERE id = v_round_id;
  END IF;

  IF v_has_course_id THEN
    UPDATE public.tournament_rounds
       SET course_id = p_course_id,
           updated_at = now()
     WHERE id = v_round_id;
  END IF;

  IF v_has_num_holes AND p_num_holes IS NOT NULL THEN
    UPDATE public.tournament_rounds
       SET num_holes = p_num_holes,
           updated_at = now()
     WHERE id = v_round_id;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'id', v_round_id
  );

EXCEPTION WHEN others THEN
  RETURN jsonb_build_object(
    'success', false,
    'message', SQLERRM
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_delete_tournament_round(
  p_tournament_id uuid,
  p_round_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean;
  v_has_scores boolean;
  v_has_hole_scores boolean;
  v_deleted_id uuid;
BEGIN
  SELECT EXISTS (
    SELECT 1
      FROM public.player_auth_mappings pam
      JOIN public.admins a ON a.player_id = pam.player_id
     WHERE pam.auth_user_id = auth.uid()
  ) INTO v_is_admin;

  IF NOT COALESCE(v_is_admin, false) THEN
    RETURN jsonb_build_object(
      'success', false,
      'message', 'Not authorized'
    );
  END IF;

  SELECT EXISTS (
    SELECT 1
      FROM public.tournament_scores ts
     WHERE ts.round_id = p_round_id
  ) INTO v_has_scores;

  IF v_has_scores THEN
    RETURN jsonb_build_object(
      'success', false,
      'message', 'Cannot delete round with existing scores'
    );
  END IF;

  IF to_regclass('public.tournament_hole_scores') IS NOT NULL THEN
    EXECUTE '
      SELECT EXISTS (
        SELECT 1
          FROM public.tournament_hole_scores ths
         WHERE ths.tournament_round_id = $1
      )
    '
    INTO v_has_hole_scores
    USING p_round_id;

    IF v_has_hole_scores THEN
      RETURN jsonb_build_object(
        'success', false,
        'message', 'Cannot delete round with existing scores'
      );
    END IF;
  END IF;

  DELETE FROM public.tournament_rounds
   WHERE id = p_round_id
     AND tournament_id = p_tournament_id
   RETURNING id INTO v_deleted_id;

  IF v_deleted_id IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'message', 'Round not found'
    );
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'id', v_deleted_id
  );

EXCEPTION WHEN others THEN
  RETURN jsonb_build_object(
    'success', false,
    'message', SQLERRM
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_upsert_tournament_round(uuid, date, integer, uuid, text, uuid, integer, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_tournament_round(uuid, uuid) TO authenticated;
