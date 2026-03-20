-- =============================================================================
-- Add Senior/Forward Tee Mappings to Season Tee Mappings
-- Updates the table to allow position group 3 for senior/forward tees
-- =============================================================================

-- First, update the table constraints to allow position group 3 and multiple tees
ALTER TABLE public.season_tee_mappings 
DROP CONSTRAINT IF EXISTS season_tee_mappings_position_group_check;

ALTER TABLE public.season_tee_mappings 
DROP CONSTRAINT IF EXISTS season_tee_mappings_season_id_course_id_position_group_key;

ALTER TABLE public.season_tee_mappings 
ADD CONSTRAINT season_tee_mappings_position_group_check 
CHECK (position_group IN (1, 2, 3));

-- Add new unique constraint that allows multiple tees per position group
ALTER TABLE public.season_tee_mappings 
ADD CONSTRAINT season_tee_mappings_multi_tee_unique 
UNIQUE(season_id, course_id, position_group, tee_id);

-- Update the comment to reflect the new position group
COMMENT ON COLUMN public.season_tee_mappings.position_group IS 
'1 = positions 1-3 (harder tees), 2 = positions 4-6 (easier tees), 3 = seniors/forward tees';

-- Now add the senior/forward tee mappings for the active season
DO $$
DECLARE
  v_active_season_id uuid;
  v_great_blue_course_id uuid;
  v_greenback_course_id uuid;
  v_blue_great_blue_id uuid;
  v_blue_greenback_id uuid;
  v_grey_great_blue_id uuid;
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
  
  -- Get blue tee IDs for position group 1 flexibility
  SELECT id INTO v_blue_great_blue_id FROM public.tees 
  WHERE course_id = v_great_blue_course_id AND name = 'BLUE' AND slope = 126 LIMIT 1;
  
  SELECT id INTO v_blue_greenback_id FROM public.tees 
  WHERE course_id = v_greenback_course_id AND name = 'BLUE' AND slope = 125 LIMIT 1;
  
  -- Get grey tee IDs for senior/forward tees
  SELECT id INTO v_grey_great_blue_id FROM public.tees 
  WHERE course_id = v_great_blue_course_id AND name = 'GREY' AND slope = 114 LIMIT 1;
  
  SELECT id INTO v_grey_greenback_id FROM public.tees 
  WHERE course_id = v_greenback_course_id AND name = 'GREY' AND slope = 114 LIMIT 1;
  
  -- Insert additional tee options for flexibility based on age/ability
  -- Position group 1 players can choose Burgundy (default) or Blue (if need to move up)
  -- Position group 2 players can choose Blue (default) or Grey (if age-eligible)
  INSERT INTO public.season_tee_mappings (season_id, course_id, position_group, tee_id, created_at)
  VALUES 
    (v_active_season_id, v_great_blue_course_id, 1, v_blue_great_blue_id, NOW()),
    (v_active_season_id, v_greenback_course_id, 1, v_blue_greenback_id, NOW()),
    (v_active_season_id, v_great_blue_course_id, 2, v_grey_great_blue_id, NOW()),
    (v_active_season_id, v_greenback_course_id, 2, v_grey_greenback_id, NOW())
  ON CONFLICT (season_id, course_id, position_group, tee_id) DO NOTHING;
  
  RAISE NOTICE 'Senior/forward tee mappings added successfully for season: %', v_active_season_id;
END $$;

-- Verify all mappings including the new senior ones
SELECT 
  s.name as season_name,
  c.name as course_name,
  stm.position_group,
  CASE stm.position_group 
    WHEN 1 THEN 'Positions 1-3 (Harder)'
    WHEN 2 THEN 'Positions 4-6 (Easier)'
    WHEN 3 THEN 'Seniors/Forward Tees'
  END as position_description,
  t.name as tee_name,
  t.slope,
  t.rating,
  t.par_total
FROM public.season_tee_mappings stm
JOIN public.seasons s ON stm.season_id = s.id
JOIN public.courses c ON stm.course_id = c.id
JOIN public.tees t ON stm.tee_id = t.id
WHERE s.is_active = true
AND (c.name ILIKE '%Great Blue (2026)%' OR c.name ILIKE '%Greenback (2026)%')
ORDER BY c.name, stm.position_group;
