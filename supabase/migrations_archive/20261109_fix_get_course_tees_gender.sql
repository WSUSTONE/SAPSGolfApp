-- get_course_tees previously returned ALL tees for a course regardless of
-- gender. SAPS is a men's league; every caller (scheduling, handicap calcs,
-- season tee mappings) expects men's ratings. Women's tees for the same name
-- carry a higher USGA rating, so without filtering the UI was showing women's
-- slope/rating when an admin picked a tee to map.
--
-- Fix: add an optional p_gender parameter (default 'men') so the function
-- returns only tees of the requested gender. All existing callers that pass no
-- gender automatically continue to receive men's tees.

CREATE OR REPLACE FUNCTION public.get_course_tees(
  p_course_id uuid,
  p_gender    text DEFAULT 'men'
)
RETURNS TABLE (
  id                  uuid,
  name                text,
  slope               integer,
  rating              numeric,
  course_id           uuid,
  back_nine_rating    numeric,
  back_nine_slope     integer,
  front_nine_rating   numeric,
  front_nine_slope    integer,
  par_back            integer,
  par_front           integer,
  par_total           integer,
  created_at          timestamptz,
  updated_at          timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    t.id,
    t.name,
    t.slope,
    t.rating::numeric,
    t.course_id,
    t.back_nine_rating::numeric,
    t.back_nine_slope,
    t.front_nine_rating::numeric,
    t.front_nine_slope,
    t.par_back,
    t.par_front,
    t.par_total,
    t.created_at,
    t.updated_at
  FROM public.tees t
  WHERE t.course_id = p_course_id
    AND (p_gender IS NULL OR t.gender = p_gender)
  ORDER BY t.name;
$$;

GRANT EXECUTE ON FUNCTION public.get_course_tees(uuid, text) TO authenticated;
