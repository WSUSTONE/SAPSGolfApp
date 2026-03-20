-- =============================================================================
-- Restore Original Herron Lakes Tee Ratings
-- Preserves historical data integrity by reverting old courses to original ratings
-- =============================================================================

-- First, let's find the old course IDs
DO $$
DECLARE
  v_old_great_blue_id uuid;
  v_old_greenback_id uuid;
BEGIN
  -- Get old course IDs (exclude the new 2026 courses)
  SELECT id INTO v_old_great_blue_id FROM public.courses 
  WHERE name ILIKE '%Great Blue%' AND name NOT ILIKE '%(2026)%' 
  LIMIT 1;
  
  SELECT id INTO v_old_greenback_id FROM public.courses 
  WHERE name ILIKE '%Greenback%' AND name NOT ILIKE '%(2026)%' 
  LIMIT 1;
  
  RAISE NOTICE 'Found old Great Blue: %, Greenback: %', v_old_great_blue_id, v_old_greenback_id;
  
  -- Clean up any season mappings for old courses to avoid conflicts
  DELETE FROM public.season_tee_mappings 
  WHERE course_id IN (v_old_great_blue_id, v_old_greenback_id);
  
  -- Update existing tees for Great Blue to original ratings
  UPDATE public.tees SET
    slope = 130,
    rating = 35.2,
    front_nine_slope = 130,
    front_nine_rating = 35.2,
    back_nine_slope = 140,
    back_nine_rating = 35.3,
    par_front = 36,
    par_back = 36,
    par_total = 72,
    updated_at = NOW()
  WHERE course_id = v_old_great_blue_id AND name = 'BLUE';
  
  UPDATE public.tees SET
    slope = 125,
    rating = 34.1,
    front_nine_slope = 125,
    front_nine_rating = 34.1,
    back_nine_slope = 125,
    back_nine_rating = 34.1,
    par_front = 36,
    par_back = 36,
    par_total = 72,
    updated_at = NOW()
  WHERE course_id = v_old_great_blue_id AND name = 'WHITE';
  
  UPDATE public.tees SET
    slope = 123,
    rating = 32.7,
    front_nine_slope = 123,
    front_nine_rating = 32.7,
    back_nine_slope = 119,
    back_nine_rating = 33.1,
    par_front = 36,
    par_back = 36,
    par_total = 72,
    updated_at = NOW()
  WHERE course_id = v_old_great_blue_id AND name = 'YELLOW';
  
  -- Update existing tees for Greenback to original ratings
  UPDATE public.tees SET
    slope = 126,
    rating = 35.0,
    front_nine_slope = 126,
    front_nine_rating = 35.0,
    back_nine_slope = 128,
    back_nine_rating = 34.6,
    par_front = 36,
    par_back = 36,
    par_total = 72,
    updated_at = NOW()
  WHERE course_id = v_old_greenback_id AND name = 'BLUE';
  
  UPDATE public.tees SET
    slope = 122,
    rating = 34.1,
    front_nine_slope = 122,
    front_nine_rating = 34.1,
    back_nine_slope = 126,
    back_nine_rating = 33.6,
    par_front = 36,
    par_back = 36,
    par_total = 72,
    updated_at = NOW()
  WHERE course_id = v_old_greenback_id AND name = 'WHITE';
  
  UPDATE public.tees SET
    slope = 114,
    rating = 32.7,
    front_nine_slope = 114,
    front_nine_rating = 32.7,
    back_nine_slope = 116,
    back_nine_rating = 32.4,
    par_front = 36,
    par_back = 36,
    par_total = 72,
    updated_at = NOW()
  WHERE course_id = v_old_greenback_id AND name = 'YELLOW';
  
  -- Add YELLOW tees if they don't exist (some courses might not have them)
  INSERT INTO public.tees (id, course_id, name, slope, rating, front_nine_slope, front_nine_rating, back_nine_slope, back_nine_rating, par_front, par_back, par_total, created_at, updated_at)
  SELECT 
    gen_random_uuid(),
    v_old_great_blue_id,
    'YELLOW',
    123,
    32.7,
    123,
    32.7,
    119,
    33.1,
    36,
    36,
    72,
    NOW(),
    NOW()
  WHERE NOT EXISTS (
    SELECT 1 FROM public.tees t 
    WHERE t.course_id = v_old_great_blue_id AND t.name = 'YELLOW'
  );
  
  INSERT INTO public.tees (id, course_id, name, slope, rating, front_nine_slope, front_nine_rating, back_nine_slope, back_nine_rating, par_front, par_back, par_total, created_at, updated_at)
  SELECT 
    gen_random_uuid(),
    v_old_greenback_id,
    'YELLOW',
    114,
    32.7,
    114,
    32.7,
    116,
    32.4,
    36,
    36,
    72,
    NOW(),
    NOW()
  WHERE NOT EXISTS (
    SELECT 1 FROM public.tees t 
    WHERE t.course_id = v_old_greenback_id AND t.name = 'YELLOW'
  );
  
  RAISE NOTICE 'Restored original tee ratings for old Herron Lakes courses';
END $$;

-- Verify the restoration
SELECT 
  'RESTORED OLD TEES' as info,
  c.name as course_name,
  t.name as tee_name,
  t.slope,
  t.rating,
  t.front_nine_slope,
  t.front_nine_rating,
  t.back_nine_slope,
  t.back_nine_rating,
  t.par_total,
  CASE 
    WHEN c.name ILIKE '%(2026)%' THEN 'NEW COURSE'
    ELSE 'OLD COURSE (RESTORED)'
  END as status
FROM public.courses c
JOIN public.tees t ON t.course_id = c.id
WHERE (c.name ILIKE '%Great Blue%' OR c.name ILIKE '%Greenback%')
  AND (c.name NOT ILIKE '%(2026)%' OR c.name ILIKE '%(2026)%')
ORDER BY status, c.name, t.slope DESC;
