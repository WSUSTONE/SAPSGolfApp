-- Migration: KP Winners tracking per week
-- Date: 2026-04-29
--
-- Tracks up to 4 KP (Closest to the Pin) winners per week.
-- Each winner is identified by player + hole number (1-18).

CREATE TABLE IF NOT EXISTS public.kp_winners (
  id          uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  season_id   uuid    NOT NULL REFERENCES public.seasons(id) ON DELETE CASCADE,
  week_number integer NOT NULL,
  player_id   uuid    NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  hole_number integer NOT NULL CHECK (hole_number BETWEEN 1 AND 18),
  created_at  timestamptz DEFAULT now(),
  UNIQUE(season_id, week_number, hole_number)
);

ALTER TABLE public.kp_winners ENABLE ROW LEVEL SECURITY;

CREATE POLICY "kp_winners_select" ON public.kp_winners
  FOR SELECT TO authenticated USING (true);


-- =============================================================================
-- set_kp_winners
-- Replaces all KP winners for a week.
-- p_winners: JSON array of {player_id, hole_number} objects.
-- Pass an empty array [] to clear the week.
-- =============================================================================
CREATE OR REPLACE FUNCTION public.set_kp_winners(
  p_season_id   uuid,
  p_week_number integer,
  p_winners     jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.kp_winners
  WHERE season_id = p_season_id AND week_number = p_week_number;

  IF p_winners IS NOT NULL AND jsonb_array_length(p_winners) > 0 THEN
    INSERT INTO public.kp_winners (season_id, week_number, player_id, hole_number)
    SELECT
      p_season_id,
      p_week_number,
      (elem->>'player_id')::uuid,
      (elem->>'hole_number')::integer
    FROM jsonb_array_elements(p_winners) AS elem
    WHERE (elem->>'player_id') IS NOT NULL
      AND (elem->>'hole_number') IS NOT NULL
    ON CONFLICT (season_id, week_number, hole_number) DO UPDATE
      SET player_id = EXCLUDED.player_id;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.set_kp_winners(uuid, integer, jsonb) TO authenticated;


-- =============================================================================
-- get_kp_winners
-- Returns KP winners for a week, ordered by hole number.
-- =============================================================================
CREATE OR REPLACE FUNCTION public.get_kp_winners(
  p_season_id   uuid,
  p_week_number integer
)
RETURNS TABLE(player_id uuid, player_name text, hole_number integer)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT kw.player_id, p.name AS player_name, kw.hole_number
  FROM public.kp_winners kw
  JOIN public.players p ON p.id = kw.player_id
  WHERE kw.season_id = p_season_id AND kw.week_number = p_week_number
  ORDER BY kw.hole_number;
$$;

GRANT EXECUTE ON FUNCTION public.get_kp_winners(uuid, integer) TO authenticated;
