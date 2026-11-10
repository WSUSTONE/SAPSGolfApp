-- =============================================================================
-- get_combo_tee_hole_sources: for a "combo" tee (name contains '/', e.g.
-- "Green/Blue", "Blue/White", "Green/Blue/White"), return which single tee's
-- markers each hole is played from.
--
-- Combo tees are imported with their own rating/slope/par and per-hole yardage,
-- so handicap/scoring already works via tees.rating/slope. Par + stroke index
-- are identical across a course's tees; only YARDAGE differs. So for each hole,
-- the combo's yardage matches exactly one single (non-combo) tee's yardage on
-- that course -- that tee is the hole's tee box. Computed live; no stored map.
--
-- match_status per hole:
--   'ok'        exactly one single tee matches the yardage
--   'ambiguous' more than one single tee shares that yardage (returns the
--               alphabetically-first as a best guess -- worth an admin glance)
--   'none'      no single tee matches (combo/single yardage data inconsistent)
--
-- Returns no rows for a non-combo tee (name without '/').
-- =============================================================================

CREATE OR REPLACE FUNCTION public.get_combo_tee_hole_sources(p_tee_id uuid)
RETURNS TABLE (
  hole_number     integer,
  yardage         integer,
  source_tee_id   uuid,
  source_tee_name text,
  match_status    text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_course uuid;
  v_name   text;
BEGIN
  SELECT t.course_id, t.name INTO v_course, v_name FROM public.tees t WHERE t.id = p_tee_id;
  IF v_course IS NULL OR v_name IS NULL OR v_name NOT LIKE '%/%' THEN
    RETURN;  -- unknown tee or not a combo
  END IF;

  RETURN QUERY
  WITH combo AS (
    SELECT cd.hole_number, cd.yardage
      FROM public.course_data cd
     WHERE cd.course_id = v_course AND cd.tee_id = p_tee_id
  ),
  singles AS (
    SELECT cd.hole_number, cd.yardage, t.id AS tee_id, t.name AS tee_name
      FROM public.course_data cd
      JOIN public.tees t ON t.id = cd.tee_id
     WHERE cd.course_id = v_course
       AND t.id <> p_tee_id
       AND t.name NOT LIKE '%/%'          -- match against single tees only
  ),
  matched AS (
    SELECT c.hole_number,
           c.yardage,
           COUNT(s.tee_id)                                            AS match_count,
           (array_agg(s.tee_id   ORDER BY s.tee_name))[1]            AS first_tee_id,
           (array_agg(s.tee_name ORDER BY s.tee_name))[1]           AS first_tee_name
      FROM combo c
      LEFT JOIN singles s
        ON s.hole_number = c.hole_number
       AND s.yardage     = c.yardage
     GROUP BY c.hole_number, c.yardage
  )
  SELECT
    m.hole_number,
    m.yardage,
    CASE WHEN m.match_count = 0 THEN NULL ELSE m.first_tee_id   END AS source_tee_id,
    CASE WHEN m.match_count = 0 THEN NULL ELSE m.first_tee_name END AS source_tee_name,
    CASE WHEN m.match_count = 0 THEN 'none'
         WHEN m.match_count > 1 THEN 'ambiguous'
         ELSE 'ok' END                                             AS match_status
  FROM matched m
  ORDER BY m.hole_number;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_combo_tee_hole_sources(uuid) TO authenticated, anon;
