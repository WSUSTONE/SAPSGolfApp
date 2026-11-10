-- =============================================================================
-- Clean Up Herron Lakes Migration Files
-- Removes the old problematic migration and keeps only the clean approach
-- =============================================================================

-- This is a placeholder migration that serves as documentation
-- The actual cleanup steps are:

-- 1. DELETE the old problematic migration file:
--    supabase/migrations/20260311_herron_lakes_tees_update.sql

-- 2. KEEP these clean migration files:
--    - 20260311_herron_lakes_new_courses.sql (creates new 2026 courses)
--    - 20260311_herron_lakes_season_mappings_setup.sql (sets up mappings)

-- 3. The new approach:
--    - Preserves historical data integrity
--    - Creates separate 2026 courses with updated ratings
--    - No foreign key constraint issues
--    - Clean separation between old and new data

-- Verification query to show the clean result:
SELECT 
  'COURSE STATUS' as info,
  c.name as course_name,
  COUNT(t.id) as tee_count,
  CASE 
    WHEN c.name ILIKE '%(2026)%' THEN 'NEW - Updated Ratings'
    ELSE 'OLD - Historical Data'
  END as status
FROM public.courses c
LEFT JOIN public.tees t ON t.course_id = c.id
WHERE c.name ILIKE '%Great Blue%' OR c.name ILIKE '%Greenback%' OR c.name ILIKE '%Herron%'
GROUP BY c.id, c.name
ORDER BY status DESC, c.name;

-- Show season mappings for new courses
SELECT 
  'SEASON MAPPINGS' as info,
  c.name as course_name,
  stm.position_group,
  CASE stm.position_group 
    WHEN 1 THEN 'Positions 1-3 (Harder)'
    WHEN 2 THEN 'Positions 4-6 (Easier)'
  END as position_description,
  t.name as tee_name,
  t.slope,
  t.rating
FROM public.season_tee_mappings stm
JOIN public.courses c ON stm.course_id = c.id
JOIN public.tees t ON stm.tee_id = t.id
WHERE c.name ILIKE '%(2026)%'
ORDER BY c.name, stm.position_group;

COMMENT ON MIGRATION IS 'Cleanup documentation for Herron Lakes migration - use new course approach';
