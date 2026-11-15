-- =============================================================================
-- Board members admin RPCs
--
-- SECURITY DEFINER functions used by Admin UI so writes do not depend on
-- client-side table RLS behavior.
-- =============================================================================

-- Optional: fix direct-write policy to correctly map auth user -> player -> admin
DROP POLICY IF EXISTS "Admins can manage board members" ON public.board_members;

CREATE POLICY "Admins can manage board members"
  ON public.board_members FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.player_auth_mappings pam
      JOIN public.admins a ON a.player_id = pam.player_id
      WHERE pam.auth_user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.player_auth_mappings pam
      JOIN public.admins a ON a.player_id = pam.player_id
      WHERE pam.auth_user_id = auth.uid()
    )
  );


-- Upsert (insert/update) board member
CREATE OR REPLACE FUNCTION public.admin_upsert_board_member(
  p_position_title text,
  p_id             uuid DEFAULT NULL,
  p_player_id      uuid DEFAULT NULL,
  p_is_voting      boolean DEFAULT true,
  p_is_active      boolean DEFAULT true,
  p_start_date     date DEFAULT NULL,
  p_end_date       date DEFAULT NULL,
  p_display_order  integer DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin      boolean;
  v_member_id     uuid;
  v_display_order integer;
BEGIN
  -- Authorization: caller must be an admin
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

  IF p_position_title IS NULL OR btrim(p_position_title) = '' THEN
    RETURN jsonb_build_object(
      'success', false,
      'message', 'Position title is required'
    );
  END IF;

  IF p_id IS NULL THEN
    -- Insert path
    IF p_display_order IS NULL THEN
      SELECT COALESCE(MAX(display_order), 0) + 1
        INTO v_display_order
        FROM public.board_members;
    ELSE
      v_display_order := p_display_order;
    END IF;

    INSERT INTO public.board_members (
      position_title,
      player_id,
      display_order,
      is_voting,
      is_active,
      start_date,
      end_date
    ) VALUES (
      btrim(p_position_title),
      p_player_id,
      v_display_order,
      COALESCE(p_is_voting, true),
      COALESCE(p_is_active, true),
      p_start_date,
      p_end_date
    )
    RETURNING id INTO v_member_id;
  ELSE
    -- Update path
    UPDATE public.board_members
       SET position_title = btrim(p_position_title),
           player_id      = p_player_id,
           is_voting      = COALESCE(p_is_voting, true),
           is_active      = COALESCE(p_is_active, true),
           start_date     = p_start_date,
           end_date       = p_end_date,
           display_order  = COALESCE(p_display_order, display_order),
           updated_at     = now()
     WHERE id = p_id
     RETURNING id INTO v_member_id;

    IF v_member_id IS NULL THEN
      RETURN jsonb_build_object(
        'success', false,
        'message', 'Board member not found'
      );
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'id', v_member_id
  );

EXCEPTION WHEN others THEN
  RETURN jsonb_build_object(
    'success', false,
    'message', SQLERRM
  );
END;
$$;


-- Delete board member
CREATE OR REPLACE FUNCTION public.admin_delete_board_member(
  p_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin  boolean;
  v_deleted_id uuid;
BEGIN
  -- Authorization: caller must be an admin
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

  DELETE FROM public.board_members
   WHERE id = p_id
   RETURNING id INTO v_deleted_id;

  IF v_deleted_id IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'message', 'Board member not found'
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


-- Swap display order between two rows
CREATE OR REPLACE FUNCTION public.admin_swap_board_member_order(
  p_member_a_id uuid,
  p_member_b_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean;
  v_a_order  integer;
  v_b_order  integer;
BEGIN
  -- Authorization: caller must be an admin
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

  SELECT display_order
    INTO v_a_order
    FROM public.board_members
   WHERE id = p_member_a_id;

  SELECT display_order
    INTO v_b_order
    FROM public.board_members
   WHERE id = p_member_b_id;

  IF v_a_order IS NULL OR v_b_order IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'message', 'One or both board members not found'
    );
  END IF;

  UPDATE public.board_members
     SET display_order = v_b_order,
         updated_at = now()
   WHERE id = p_member_a_id;

  UPDATE public.board_members
     SET display_order = v_a_order,
         updated_at = now()
   WHERE id = p_member_b_id;

  RETURN jsonb_build_object('success', true);

EXCEPTION WHEN others THEN
  RETURN jsonb_build_object(
    'success', false,
    'message', SQLERRM
  );
END;
$$;


GRANT EXECUTE ON FUNCTION public.admin_upsert_board_member(text, uuid, uuid, boolean, boolean, date, date, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_board_member(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_swap_board_member_order(uuid, uuid) TO authenticated;
