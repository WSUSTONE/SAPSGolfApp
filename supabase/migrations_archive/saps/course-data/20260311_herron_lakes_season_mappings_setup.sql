-- =============================================================================
-- Set Up Initial Season Tee Mappings for Herron Lakes Courses
-- This creates the default mappings for position groups 1-3 and 4-6
-- =============================================================================

-- First, let's find the active season
DO $$
DECLARE
  v_active_season_id uuid;
  v_great_blue_course_id uuid;
  v_greenback_course_id uuid;
  v_burgundy_men_tee_id uuid;
  v_blue_men_tee_id uuid;
  v_grey_men_tee_id uuid;
  v_burgundy_greenback_id uuid;
  v_blue_greenback_id uuid;
  v_grey_greenback_id uuid;
BEGIN
  -- Get the active season
  SELECT id INTO v_active_season_id
  FROM public.seasons
  WHERE is_active = true
  LIMIT 1;
  
  IF v_active_season_id IS NULL THEN
    RAISE EXCEPTION 'No active season found. Please activate a season first.';
  END IF;
  
  -- Get course IDs for new 2026 courses
  SELECT id INTO v_great_blue_course_id FROM public.courses WHERE name ILIKE '%Great Blue (2026)%' LIMIT 1;
  SELECT id INTO v_greenback_course_id FROM public.courses WHERE name ILIKE '%Greenback (2026)%' LIMIT 1;
  
  IF v_great_blue_course_id IS NULL OR v_greenback_course_id IS NULL THEN
    RAISE EXCEPTION 'Great Blue (2026) or Greenback (2026) courses not found. Please run the new courses migration first.';
  END IF;
  
  -- Get tee IDs for Great Blue (using men's tees only)
  SELECT id INTO v_burgundy_men_tee_id FROM public.tees WHERE course_id = v_great_blue_course_id AND name = 'BURGUNDY' AND slope = 136 LIMIT 1;
  SELECT id INTO v_blue_men_tee_id FROM public.tees WHERE course_id = v_great_blue_course_id AND name = 'BLUE' AND slope = 126 LIMIT 1;
  SELECT id INTO v_grey_men_tee_id FROM public.tees WHERE course_id = v_great_blue_course_id AND name = 'GREY' AND slope = 114 LIMIT 1;
  
  -- Get tee IDs for Greenback (using men's tees only)
  SELECT id INTO v_burgundy_greenback_id FROM public.tees WHERE course_id = v_greenback_course_id AND name = 'BURGUNDY' AND slope = 127 LIMIT 1;
  SELECT id INTO v_blue_greenback_id FROM public.tees WHERE course_id = v_greenback_course_id AND name = 'BLUE' AND slope = 125 LIMIT 1;
  SELECT id INTO v_grey_greenback_id FROM public.tees WHERE course_id = v_greenback_course_id AND name = 'GREY' AND slope = 114 LIMIT 1;
  
  -- Clear existing mappings for these courses
  DELETE FROM public.season_tee_mappings 
  WHERE season_id = v_active_season_id 
  AND (course_id = v_great_blue_course_id OR course_id = v_greenback_course_id);
  
  -- Insert mappings for Great Blue
  -- Position Group 1 (Positions 1-3) - Harder tees (use Burgundy)
  INSERT INTO public.season_tee_mappings (season_id, course_id, position_group, tee_id, created_at)
  VALUES 
    (v_active_season_id, v_great_blue_course_id, 1, v_burgundy_men_tee_id, NOW());
  
  -- Position Group 2 (Positions 4-6) - Easier tees (use Blue)  
  INSERT INTO public.season_tee_mappings (season_id, course_id, position_group, tee_id, created_at)
  VALUES 
    (v_active_season_id, v_great_blue_course_id, 2, v_blue_men_tee_id, NOW());
  
  -- Insert mappings for Greenback
  -- Position Group 1 (Positions 1-3) - Harder tees (use Burgundy)
  INSERT INTO public.season_tee_mappings (season_id, course_id, position_group, tee_id, created_at)
  VALUES 
    (v_active_season_id, v_greenback_course_id, 1, v_burgundy_greenback_id, NOW());
  
  -- Position Group 2 (Positions 4-6) - Easier tees (use Blue)
  INSERT INTO public.season_tee_mappings (season_id, course_id, position_group, tee_id, created_at)
  VALUES 
    (v_active_season_id, v_greenback_course_id, 2, v_blue_greenback_id, NOW());
  
  RAISE NOTICE 'Herron Lakes season tee mappings set up successfully for season: %', v_active_season_id;
END $$;

-- Verify the mappings were created
SELECT 
  s.name as season_name,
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
JOIN public.seasons s ON stm.season_id = s.id
JOIN public.courses c ON stm.course_id = c.id
JOIN public.tees t ON stm.tee_id = t.id
WHERE s.is_active = true
AND (c.name ILIKE '%Great Blue (2026)%' OR c.name ILIKE '%Greenback (2026)%')
ORDER BY c.name, stm.position_group;
