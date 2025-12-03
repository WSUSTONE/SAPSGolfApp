-- Create function to get tees by course IDs (bypasses RLS)
CREATE OR REPLACE FUNCTION get_tees_by_course_ids(p_course_ids uuid[])
RETURNS TABLE (
  id uuid,
  course_id uuid,
  name text,
  slope integer,
  rating numeric,
  par_total integer
)
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT t.id, t.course_id, t.name, t.slope, t.rating::numeric, t.par_total
  FROM tees t
  WHERE t.course_id = ANY(p_course_ids);
$$;

-- Grant execute to authenticated users
GRANT EXECUTE ON FUNCTION get_tees_by_course_ids(uuid[]) TO authenticated;
