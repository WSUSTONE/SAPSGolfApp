-- =============================================================================
-- Diagnostic: course_data vs player_match tee_id alignment
-- Run this in Supabase SQL editor and share the results
-- =============================================================================

-- 1. Tees that exist for the 2026 courses
SELECT
  '1_tees' AS check_name,
  c.name AS course_name,
  t.id AS tee_id,
  t.name AS tee_name,
  t.slope,
  t.rating
FROM public.tees t
JOIN public.courses c ON c.id = t.course_id
WHERE c.name ILIKE '%(2026)%'
ORDER BY c.name, t.name;

-- 2. course_data rows for the 2026 courses (count per tee)
SELECT
  '2_course_data' AS check_name,
  c.name AS course_name,
  cd.tee_id,
  t.name AS tee_name,
  COUNT(*) AS hole_count
FROM public.course_data cd
JOIN public.courses c ON c.id = cd.course_id
LEFT JOIN public.tees t ON t.id = cd.tee_id
WHERE c.name ILIKE '%(2026)%'
GROUP BY c.name, cd.tee_id, t.name
ORDER BY c.name, t.name;

-- 3. Tee IDs used in recent player matches for these courses
SELECT
  '3_player_match_tees' AS check_name,
  c.name AS course_name,
  pm.player_tee_id AS match_tee_id,
  t.name AS tee_name,
  t.slope,
  EXISTS (
    SELECT 1 FROM public.course_data cd
    WHERE cd.tee_id = pm.player_tee_id AND cd.course_id = m.course_id
  ) AS has_course_data
FROM public.player_matches pm
JOIN public.matches m ON m.id = pm.match_id
JOIN public.courses c ON c.id = m.course_id
LEFT JOIN public.tees t ON t.id = pm.player_tee_id
WHERE c.name ILIKE '%(2026)%'
GROUP BY c.name, pm.player_tee_id, t.name, t.slope, m.course_id
ORDER BY c.name, t.name;
