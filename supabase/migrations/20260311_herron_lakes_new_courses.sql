-- =============================================================================
-- Create New Herron Lakes Courses with Updated 2026 Ratings
-- Preserves historical data integrity by keeping old courses separate
-- =============================================================================

-- First, let's find the old course IDs to reference them
DO $$
DECLARE
  v_old_great_blue_id uuid;
  v_old_greenback_id uuid;
  v_new_great_blue_id uuid;
  v_new_greenback_id uuid;
BEGIN
  -- Get old course IDs
  SELECT id INTO v_old_great_blue_id FROM public.courses WHERE name ILIKE '%Great Blue%' LIMIT 1;
  SELECT id INTO v_old_greenback_id FROM public.courses WHERE name ILIKE '%Greenback%' LIMIT 1;
  
  RAISE NOTICE 'Found old Great Blue: %, Greenback: %', v_old_great_blue_id, v_old_greenback_id;
  
  -- Create new courses for 2026 ratings
  INSERT INTO public.courses (id, name, city, state, created_at, updated_at)
  VALUES (
    gen_random_uuid(),
    'Herron Lakes - Great Blue (2026)',
    'Herrin',
    'IL',
    NOW(),
    NOW()
  ) RETURNING id INTO v_new_great_blue_id;
  
  INSERT INTO public.courses (id, name, city, state, created_at, updated_at)
  VALUES (
    gen_random_uuid(),
    'Herron Lakes - Greenback (2026)',
    'Herrin',
    'IL',
    NOW(),
    NOW()
  ) RETURNING id INTO v_new_greenback_id;
  
  RAISE NOTICE 'Created new Great Blue: %, Greenback: %', v_new_great_blue_id, v_new_greenback_id;
  
  -- Insert tees for new Great Blue course
  INSERT INTO public.tees (id, course_id, name, slope, rating, front_nine_slope, front_nine_rating, back_nine_slope, back_nine_rating, par_front, par_back, par_total, created_at, updated_at)
  SELECT 
    gen_random_uuid(),
    v_new_great_blue_id,
    tee_data.name,
    tee_data.slope,
    tee_data.rating,
    tee_data.front_nine_slope,
    tee_data.front_nine_rating,
    tee_data.back_nine_slope,
    tee_data.back_nine_rating,
    tee_data.par_front,
    tee_data.par_back,
    tee_data.par_total,
    NOW(),
    NOW()
  FROM (VALUES 
    -- Great Blue - Men's Tees
    ('GREEN', 7007, 'Men', 74.4, 140, 37.1, 137, 36, 37.3, 142, 36, 36, 72),
    ('BURGUNDY', 6510, 'Men', 72.0, 136, 35.8, 132, 36, 36.2, 139, 36, 36, 72),
    ('BLUE', 5959, 'Men', 69.5, 126, 34.4, 124, 36, 35.1, 127, 36, 36, 72),
    ('GREY', 5262, 'Men', 66.2, 114, 32.8, 110, 36, 33.4, 118, 36, 36, 72),
    ('WHITE', 4030, 'Men', 61.5, 105, 30.6, 102, 36, 30.9, 108, 36, 36, 72),
    -- Great Blue - Women's Tees
    ('BURGUNDY', 6510, 'Women', 78.4, 141, 39.0, 136, 36, 39.4, 146, 36, 36, 72),
    ('BLUE', 5959, 'Women', 75.0, 135, 37.3, 128, 36, 37.7, 142, 36, 36, 72),
    ('GREY', 5262, 'Women', 70.9, 130, 35.1, 127, 36, 35.8, 133, 36, 36, 72),
    ('WHITE', 4030, 'Women', 64.1, 105, 31.6, 106, 36, 32.5, 103, 36, 36, 72)
  ) AS tee_data(name, length, gender, rating, slope, front_nine_rating, front_nine_slope, par_front, back_nine_rating, back_nine_slope, par_back, par_total);
  
  -- Insert tees for new Greenback course
  INSERT INTO public.tees (id, course_id, name, slope, rating, front_nine_slope, front_nine_rating, back_nine_slope, back_nine_rating, par_front, par_back, par_total, created_at, updated_at)
  SELECT 
    gen_random_uuid(),
    v_new_greenback_id,
    tee_data.name,
    tee_data.slope,
    tee_data.rating,
    tee_data.front_nine_slope,
    tee_data.front_nine_rating,
    tee_data.back_nine_slope,
    tee_data.back_nine_rating,
    tee_data.par_front,
    tee_data.par_back,
    tee_data.par_total,
    NOW(),
    NOW()
  FROM (VALUES 
    -- Greenback - Men's Tees
    ('GREEN', 6612, 'Men', 71.9, 136, 36.3, 141, 36, 35.6, 131, 36, 36, 72),
    ('BURGUNDY', 6182, 'Men', 70.1, 127, 35.4, 128, 36, 34.7, 125, 36, 36, 72),
    ('BLUE', 5775, 'Men', 68.1, 125, 34.6, 126, 36, 33.5, 123, 36, 36, 72),
    ('GREY', 5264, 'Men', 65.8, 114, 33.7, 114, 36, 32.1, 113, 36, 36, 72),
    ('WHITE', 3877, 'Men', 60.3, 105, 30.6, 107, 36, 29.7, 103, 36, 36, 72),
    -- Greenback - Women's Tees
    ('BURGUNDY', 6182, 'Women', 75.6, 136, 38.2, 137, 36, 37.4, 134, 36, 36, 72),
    ('BLUE', 5775, 'Women', 73.3, 131, 37.0, 133, 36, 36.3, 128, 36, 36, 72)
  ) AS tee_data(name, length, gender, rating, slope, front_nine_rating, front_nine_slope, par_front, back_nine_rating, back_nine_slope, par_back, par_total);
  
  RAISE NOTICE 'Created tees for both new courses';
END $$;

-- Verify the new courses and tees were created
SELECT 
  c.name as course_name,
  t.name as tee_name,
  t.slope,
  t.rating,
  t.front_nine_slope,
  t.front_nine_rating,
  t.back_nine_slope,
  t.back_nine_rating,
  t.par_total
FROM public.courses c
JOIN public.tees t ON t.course_id = c.id
WHERE c.name ILIKE '%(2026)%'
ORDER BY c.name, t.slope DESC;
