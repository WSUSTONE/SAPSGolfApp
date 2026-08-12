-- =============================================================================
-- get_tees_for_hcp_preview: return par_total
--
-- The Course HCP Preview is gaining an "18 Holes" scenario alongside
-- Front / Back / Front+Back. An 18-hole course handicap needs the 18-hole par,
-- which the RPC did not return — only par_front and par_back.
--
-- Deriving it client-side as par_front + par_back is not safe: on the par-71
-- courses (Bandon Trails, Old Macdonald, Pacific Dunes) those two columns are
-- themselves wrong and sum to 72. par_total is the authoritative value.
--
-- The return type changes, so the function must be dropped and recreated —
-- CREATE OR REPLACE cannot alter OUT parameters.
-- =============================================================================

DROP FUNCTION IF EXISTS public.get_tees_for_hcp_preview(uuid);

CREATE FUNCTION public.get_tees_for_hcp_preview(
  p_course_id uuid
)
RETURNS TABLE (
  id                uuid,
  name              text,
  gender            text,
  slope             integer,
  rating            numeric,
  front_nine_slope  integer,
  front_nine_rating numeric,
  back_nine_slope   integer,
  back_nine_rating  numeric,
  par_front         integer,
  par_back          integer,
  par_total         integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    t.id,
    t.name,
    t.gender,
    t.slope,
    t.rating::numeric,
    t.front_nine_slope,
    t.front_nine_rating::numeric,
    t.back_nine_slope,
    t.back_nine_rating::numeric,
    t.par_front,
    t.par_back,
    t.par_total
  FROM public.tees t
  WHERE t.course_id = p_course_id
  ORDER BY t.gender NULLS LAST, t.name;
$$;

GRANT EXECUTE ON FUNCTION public.get_tees_for_hcp_preview(uuid) TO authenticated;
