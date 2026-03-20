-- admin_update_player_dues(p_player_id, p_season_id, p_paid_in_full, p_amount_paid)
--
-- Upserts a season_signups row for the given player+season.
-- SECURITY DEFINER bypasses RLS so admins can update dues from the client.
CREATE OR REPLACE FUNCTION public.admin_update_player_dues(
  p_player_id    uuid,
  p_season_id    uuid,
  p_paid_in_full boolean DEFAULT false,
  p_amount_paid  numeric DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_signup_id uuid;
BEGIN
  -- Try to find existing signup
  SELECT id INTO v_signup_id
    FROM season_signups
   WHERE player_id = p_player_id
     AND season_id = p_season_id;

  IF v_signup_id IS NOT NULL THEN
    UPDATE season_signups
       SET paid_in_full = p_paid_in_full,
           amount_paid  = p_amount_paid,
           updated_at   = now()
     WHERE id = v_signup_id;
  ELSE
    INSERT INTO season_signups (player_id, season_id, paid_in_full, amount_paid)
    VALUES (p_player_id, p_season_id, p_paid_in_full, p_amount_paid)
    RETURNING id INTO v_signup_id;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'signup_id', v_signup_id,
    'paid_in_full', p_paid_in_full,
    'amount_paid', p_amount_paid
  );

EXCEPTION WHEN others THEN
  RETURN jsonb_build_object(
    'success', false,
    'message', SQLERRM
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_update_player_dues(uuid, uuid, boolean, numeric) TO authenticated;
