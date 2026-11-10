-- Migration: Allow null player_id in kp_winners for "no winner" entries
-- Date: 2026-04-29

ALTER TABLE public.kp_winners ALTER COLUMN player_id DROP NOT NULL;

-- Recreate set_kp_winners: null player_id = explicit "no winner" for that hole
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
      CASE WHEN (elem->>'player_id') IS NOT NULL
        THEN (elem->>'player_id')::uuid
        ELSE NULL
      END,
      (elem->>'hole_number')::integer
    FROM jsonb_array_elements(p_winners) AS elem
    WHERE (elem->>'hole_number') IS NOT NULL
    ON CONFLICT (season_id, week_number, hole_number) DO UPDATE
      SET player_id = EXCLUDED.player_id;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.set_kp_winners(uuid, integer, jsonb) TO authenticated;

-- Recreate get_kp_winners: LEFT JOIN so null player_id rows are still returned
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
  LEFT JOIN public.players p ON p.id = kw.player_id
  WHERE kw.season_id = p_season_id AND kw.week_number = p_week_number
  ORDER BY kw.hole_number;
$$;

GRANT EXECUTE ON FUNCTION public.get_kp_winners(uuid, integer) TO authenticated;
