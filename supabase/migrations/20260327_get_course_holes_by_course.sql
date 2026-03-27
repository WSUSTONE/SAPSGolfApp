-- =============================================================================
-- RPC: get_course_holes_by_course
-- Returns one row per hole for a course, picking any available tee.
-- Used by the tournament scorecard where a specific tee isn't required —
-- par is the same across all tees for a given course.
-- Returns: hole_number, par, stroke_index, yardage (from the first available tee)
-- =============================================================================

CREATE OR REPLACE FUNCTION public.get_course_holes_by_course(p_course_id uuid)
RETURNS TABLE (
  hole_number    integer,
  par            integer,
  stroke_index   integer,
  yardage        integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT DISTINCT ON (cd.hole_number)
    cd.hole_number,
    cd.par,
    cd.stroke_index,
    cd.yardage
  FROM public.course_data cd
  WHERE cd.course_id = p_course_id
  ORDER BY cd.hole_number ASC, cd.tee_id ASC;
$$;

GRANT EXECUTE ON FUNCTION public.get_course_holes_by_course(uuid) TO authenticated, anon;
