-- =============================================================================
-- Per-round "counts toward overall winner" flag.
--
-- The overall tournament leaderboard sums each team's per-round net across the
-- rounds the admin marks as counting. e.g. a year-end tournament counts Day 1 +
-- Day 2 (Best-3-of-4 team days) but NOT the individual practice round.
--
-- Defaults to true so existing rounds keep counting; the admin unchecks the
-- ones that shouldn't (practice rounds, etc.).
-- =============================================================================

ALTER TABLE public.tournament_rounds
  ADD COLUMN IF NOT EXISTS counts_toward_overall boolean NOT NULL DEFAULT true;

CREATE OR REPLACE FUNCTION public.admin_set_round_counts_toward_overall(
  p_round_id uuid,
  p_counts   boolean
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.player_auth_mappings pam
      JOIN public.admins a ON a.player_id = pam.player_id
     WHERE pam.auth_user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  UPDATE public.tournament_rounds
     SET counts_toward_overall = COALESCE(p_counts, true),
         updated_at            = now()
   WHERE id = p_round_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_set_round_counts_toward_overall(uuid, boolean) TO authenticated;
