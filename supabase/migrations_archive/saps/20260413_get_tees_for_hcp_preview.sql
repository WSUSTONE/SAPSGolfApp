-- =============================================================================
-- RPC: get tees for a course for the Course HCP Preview UI
--
-- Returns all tees for a course including the gender column so the UI can
-- distinguish men's from women's tees in the dropdown.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.get_tees_for_hcp_preview(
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
  par_back          integer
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
    t.par_back
  FROM public.tees t
  WHERE t.course_id = p_course_id
  ORDER BY t.gender NULLS LAST, t.name;
$$;

GRANT EXECUTE ON FUNCTION public.get_tees_for_hcp_preview(uuid) TO authenticated;
