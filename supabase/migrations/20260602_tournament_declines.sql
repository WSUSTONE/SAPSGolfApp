-- =============================================================================
-- Tournament Declines
--
-- Lets a member explicitly say "I'm not coming" so admins (and notification
-- pipelines) know they shouldn't keep getting prompted to sign up.
--
-- Modelled as a separate table (mirror of tournament_signups) rather than a
-- status column on tournament_signups, so existing signup queries keep their
-- meaning ("I'm in") and don't need filter clauses everywhere.
--
-- Sign-up and decline are mutually exclusive — declining clears any signup,
-- and signing up clears any decline.
-- =============================================================================

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. tournament_declines table
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.tournament_declines (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id     uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  tournament_id uuid NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  declined_at   timestamptz NOT NULL DEFAULT now(),
  reason        text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (player_id, tournament_id)
);

CREATE INDEX IF NOT EXISTS idx_tournament_declines_tournament_id
  ON public.tournament_declines(tournament_id);
CREATE INDEX IF NOT EXISTS idx_tournament_declines_player_id
  ON public.tournament_declines(player_id);

COMMENT ON TABLE public.tournament_declines IS
  'Explicit "not coming" responses. Mutually exclusive with tournament_signups for the same (player, tournament).';

ALTER TABLE public.tournament_declines ENABLE ROW LEVEL SECURITY;

-- SELECT: admin-visible. Players can see their own.
DROP POLICY IF EXISTS "tournament_declines_select_own_or_admin" ON public.tournament_declines;
CREATE POLICY "tournament_declines_select_own_or_admin"
  ON public.tournament_declines
  FOR SELECT
  TO authenticated
  USING (
    player_id IN (
      SELECT player_id FROM public.player_auth_mappings
      WHERE auth_user_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1
      FROM public.admins a
      JOIN public.player_auth_mappings pam ON pam.player_id = a.player_id
      WHERE pam.auth_user_id = auth.uid()
    )
  );

-- INSERT/UPDATE/DELETE go through the SECURITY DEFINER RPCs below.

-- updated_at trigger
CREATE OR REPLACE FUNCTION public.update_tournament_declines_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_tournament_declines_updated_at ON public.tournament_declines;
CREATE TRIGGER trg_tournament_declines_updated_at
  BEFORE UPDATE ON public.tournament_declines
  FOR EACH ROW
  EXECUTE FUNCTION public.update_tournament_declines_updated_at();


-- ─────────────────────────────────────────────────────────────────────────────
-- 2. decline_tournament — current player declines. Idempotent. If the player
--    had an active signup, it's withdrawn (deleted) so the two states stay
--    mutually exclusive.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.decline_tournament(
  p_tournament_id uuid,
  p_reason        text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_player_id uuid;
  v_decline_id uuid;
  v_tournament_exists boolean;
BEGIN
  SELECT player_id INTO v_player_id
  FROM public.player_auth_mappings
  WHERE auth_user_id = auth.uid();

  IF v_player_id IS NULL THEN
    RAISE EXCEPTION 'Player not linked to authenticated user';
  END IF;

  SELECT TRUE INTO v_tournament_exists
  FROM public.tournaments
  WHERE id = p_tournament_id;

  IF NOT v_tournament_exists THEN
    RAISE EXCEPTION 'Tournament not found';
  END IF;

  -- Clear any active signup (decline supersedes signup)
  DELETE FROM public.tournament_signups
  WHERE player_id = v_player_id AND tournament_id = p_tournament_id;

  -- Upsert the decline (re-declining updates reason + declined_at)
  INSERT INTO public.tournament_declines (player_id, tournament_id, reason)
  VALUES (v_player_id, p_tournament_id, NULLIF(trim(COALESCE(p_reason, '')), ''))
  ON CONFLICT (player_id, tournament_id) DO UPDATE
  SET reason      = EXCLUDED.reason,
      declined_at = now(),
      updated_at  = now()
  RETURNING id INTO v_decline_id;

  RETURN jsonb_build_object(
    'id', v_decline_id,
    'player_id', v_player_id,
    'tournament_id', p_tournament_id,
    'declined_at', now()
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.decline_tournament(uuid, text) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────────
-- 3. undecline_tournament — current player clears their decline (changed
--    their mind). Doesn't sign them up; they still have to actively sign up.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.undecline_tournament(
  p_tournament_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_player_id uuid;
  v_deleted boolean;
BEGIN
  SELECT player_id INTO v_player_id
  FROM public.player_auth_mappings
  WHERE auth_user_id = auth.uid();

  IF v_player_id IS NULL THEN
    RAISE EXCEPTION 'Player not linked to authenticated user';
  END IF;

  DELETE FROM public.tournament_declines
  WHERE player_id = v_player_id AND tournament_id = p_tournament_id;

  v_deleted := FOUND;

  RETURN jsonb_build_object(
    'success', v_deleted,
    'player_id', v_player_id,
    'tournament_id', p_tournament_id
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.undecline_tournament(uuid) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────────
-- 4. get_player_tournament_decline — current player's decline status for a
--    tournament (NULL if not declined).
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.get_player_tournament_decline(
  p_tournament_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
DECLARE
  v_player_id uuid;
  v_result    jsonb;
BEGIN
  SELECT player_id INTO v_player_id
  FROM public.player_auth_mappings
  WHERE auth_user_id = auth.uid();

  IF v_player_id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT jsonb_build_object(
    'id', td.id,
    'player_id', td.player_id,
    'tournament_id', td.tournament_id,
    'declined_at', td.declined_at,
    'reason', td.reason
  ) INTO v_result
  FROM public.tournament_declines td
  WHERE td.player_id = v_player_id AND td.tournament_id = p_tournament_id;

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_tournament_decline(uuid) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────────
-- 5. get_tournament_declines — admin view of who has declined a tournament.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.get_tournament_declines(
  p_tournament_id uuid
)
RETURNS TABLE (
  decline_id    uuid,
  player_id     uuid,
  player_name   text,
  declined_at   timestamptz,
  reason        text
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT
    td.id           AS decline_id,
    td.player_id,
    p.name          AS player_name,
    td.declined_at,
    td.reason
  FROM public.tournament_declines td
  JOIN public.players p ON p.id = td.player_id
  WHERE td.tournament_id = p_tournament_id
  ORDER BY td.declined_at ASC;
$$;

GRANT EXECUTE ON FUNCTION public.get_tournament_declines(uuid) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────────
-- 6. Update sign_up_for_tournament to clear any decline when a player signs
--    up — keeps the two states mutually exclusive.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.sign_up_for_tournament(p_tournament_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_player_id uuid;
  v_signup_id uuid;
  v_max_participants integer;
  v_current_count integer;
  v_registration_deadline date;
  v_is_registration_open boolean;
BEGIN
  SELECT player_id INTO v_player_id
  FROM public.player_auth_mappings
  WHERE auth_user_id = auth.uid();

  IF v_player_id IS NULL THEN
    RAISE EXCEPTION 'Player not linked to authenticated user';
  END IF;

  SELECT is_registration_open, max_participants, registration_deadline
  INTO v_is_registration_open, v_max_participants, v_registration_deadline
  FROM public.tournaments
  WHERE id = p_tournament_id;

  IF v_is_registration_open IS NULL THEN
    RAISE EXCEPTION 'Tournament not found';
  END IF;

  IF NOT v_is_registration_open THEN
    RAISE EXCEPTION 'Registration is not open for this tournament';
  END IF;

  IF v_registration_deadline IS NOT NULL AND v_registration_deadline < CURRENT_DATE THEN
    RAISE EXCEPTION 'Registration deadline has passed';
  END IF;

  -- Clear any prior decline (signing up supersedes declining)
  DELETE FROM public.tournament_declines
  WHERE player_id = v_player_id AND tournament_id = p_tournament_id;

  SELECT id INTO v_signup_id
  FROM public.tournament_signups
  WHERE player_id = v_player_id AND tournament_id = p_tournament_id;

  IF v_signup_id IS NOT NULL THEN
    RETURN jsonb_build_object(
      'id', v_signup_id,
      'player_id', v_player_id,
      'tournament_id', p_tournament_id,
      'signed_up_at', (SELECT signed_up_at FROM public.tournament_signups WHERE id = v_signup_id),
      'already_signed_up', true
    );
  END IF;

  IF v_max_participants IS NOT NULL THEN
    SELECT COUNT(*) INTO v_current_count
    FROM public.tournament_signups
    WHERE tournament_id = p_tournament_id;

    IF v_current_count >= v_max_participants THEN
      RAISE EXCEPTION 'Tournament is at capacity (%)', v_max_participants;
    END IF;
  END IF;

  INSERT INTO public.tournament_signups (player_id, tournament_id)
  VALUES (v_player_id, p_tournament_id)
  RETURNING id INTO v_signup_id;

  RETURN jsonb_build_object(
    'id', v_signup_id,
    'player_id', v_player_id,
    'tournament_id', p_tournament_id,
    'signed_up_at', now(),
    'already_signed_up', false
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.sign_up_for_tournament(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.sign_up_for_tournament(uuid) TO anon;
