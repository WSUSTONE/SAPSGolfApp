-- =============================================================================
-- Fix get_course_holes: fall back to any tee when specific tee has no hole data
--
-- course_data stores holes keyed by tee_id. When a player_tee_id is updated
-- (e.g. swapping women's tees for men's) the new tee may not have rows in
-- course_data yet, causing scorecards to show "No holes found" in both web
-- and mobile.
--
-- Fix: resolve the tee_id to query first — use the requested tee if it has
-- hole data, otherwise fall back to any available tee for the course.
-- Par and stroke index are the same across all tees; only yardage differs.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.get_course_holes(
  p_course_id uuid,
  p_tee_id    uuid
)
RETURNS TABLE (
  hole_number  integer,
  par          integer,
  stroke_index integer,
  yardage      integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT cd.hole_number, cd.par, cd.stroke_index, cd.yardage
  FROM   public.course_data cd
  WHERE  cd.course_id = p_course_id
    AND  cd.tee_id = COALESCE(
           -- Use requested tee if it has hole data
           CASE WHEN EXISTS (
             SELECT 1 FROM public.course_data x
             WHERE x.course_id = p_course_id AND x.tee_id = p_tee_id
           ) THEN p_tee_id END,
           -- Otherwise fall back to any tee that has data for this course
           (
             SELECT x.tee_id
             FROM   public.course_data x
             WHERE  x.course_id = p_course_id
             LIMIT  1
           )
         )
  ORDER BY cd.hole_number;
$$;

GRANT EXECUTE ON FUNCTION public.get_course_holes(uuid, uuid) TO authenticated, anon;
