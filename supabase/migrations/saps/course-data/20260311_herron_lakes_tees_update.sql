-- =============================================================================
-- Update Herron Lakes Courses with Correct Tee Information
-- Based on Herron Lakes Course Ratings 2026 document
-- =============================================================================

-- First, clean up any existing season tee mappings for Great Blue and Greenback courses
-- We can't delete tees directly due to foreign key constraints, so we'll update them instead

DELETE FROM public.season_tee_mappings 
WHERE course_id IN (
  SELECT id FROM public.courses WHERE name ILIKE '%Great Blue%' OR name ILIKE '%Greenback%'
);

-- Update existing tees with new data instead of deleting them to avoid foreign key constraints
-- This approach preserves references while updating the data

-- Great Blue Course Tees - Use UPSERT to handle existing tees
INSERT INTO public.tees (id, course_id, name, slope, rating, front_nine_slope, front_nine_rating, back_nine_slope, back_nine_rating, par_front, par_back, par_total, created_at, updated_at)
SELECT 
  COALESCE(t.id, gen_random_uuid()),
  c.id,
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
  COALESCE(t.created_at, NOW()),
  NOW()
FROM public.courses c
LEFT JOIN public.tees t ON t.course_id = c.id AND t.name = tee_data.name
, (VALUES 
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
) AS tee_data(name, length, gender, rating, slope, front_nine_rating, front_nine_slope, par_front, back_nine_rating, back_nine_slope, par_back, par_total)
WHERE c.name ILIKE '%Great Blue%'
ON CONFLICT (course_id, name) DO UPDATE SET
  slope = EXCLUDED.slope,
  rating = EXCLUDED.rating,
  front_nine_slope = EXCLUDED.front_nine_slope,
  front_nine_rating = EXCLUDED.front_nine_rating,
  back_nine_slope = EXCLUDED.back_nine_slope,
  back_nine_rating = EXCLUDED.back_nine_rating,
  par_front = EXCLUDED.par_front,
  par_back = EXCLUDED.par_back,
  par_total = EXCLUDED.par_total,
  updated_at = NOW();

-- Greenback Course Tees - Use UPSERT to handle existing tees
INSERT INTO public.tees (id, course_id, name, slope, rating, front_nine_slope, front_nine_rating, back_nine_slope, back_nine_rating, par_front, par_back, par_total, created_at, updated_at)
SELECT 
  COALESCE(t.id, gen_random_uuid()),
  c.id,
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
  COALESCE(t.created_at, NOW()),
  NOW()
FROM public.courses c
LEFT JOIN public.tees t ON t.course_id = c.id AND t.name = tee_data.name
, (VALUES 
  -- Greenback - Men's Tees
  ('GREEN', 6612, 'Men', 71.9, 136, 36.3, 141, 36, 35.6, 131, 36, 36, 72),
  ('BURGUNDY', 6182, 'Men', 70.1, 127, 35.4, 128, 36, 34.7, 125, 36, 36, 72),
  ('BLUE', 5775, 'Men', 68.1, 125, 34.6, 126, 36, 33.5, 123, 36, 36, 72),
  ('GREY', 5264, 'Men', 65.8, 114, 33.7, 114, 36, 32.1, 113, 36, 36, 72),
  ('WHITE', 3877, 'Men', 60.3, 105, 30.6, 107, 36, 29.7, 103, 36, 36, 72),
  -- Greenback - Women's Tees
  ('BURGUNDY', 6182, 'Women', 75.6, 136, 38.2, 137, 36, 37.4, 134, 36, 36, 72),
  ('BLUE', 5775, 'Women', 73.3, 131, 37.0, 133, 36, 36.3, 128, 36, 36, 72)
) AS tee_data(name, length, gender, rating, slope, front_nine_rating, front_nine_slope, par_front, back_nine_rating, back_nine_slope, par_back, par_total)
WHERE c.name ILIKE '%Greenback%'
ON CONFLICT (course_id, name) DO UPDATE SET
  slope = EXCLUDED.slope,
  rating = EXCLUDED.rating,
  front_nine_slope = EXCLUDED.front_nine_slope,
  front_nine_rating = EXCLUDED.front_nine_rating,
  back_nine_slope = EXCLUDED.back_nine_slope,
  back_nine_rating = EXCLUDED.back_nine_rating,
  par_front = EXCLUDED.par_front,
  par_back = EXCLUDED.par_back,
  par_total = EXCLUDED.par_total,
  updated_at = NOW();

-- Add comments to identify the courses
COMMENT ON TABLE public.tees IS 'Tee information for all courses including Herron Lakes Great Blue and Greenback';

-- Create unique constraint for UPSERT to work properly
ALTER TABLE public.tees ADD CONSTRAINT IF NOT EXISTS tees_course_name_unique UNIQUE(course_id, name);

-- Create indexes for performance if they don't exist
CREATE INDEX IF NOT EXISTS idx_tees_course_name ON public.tees(course_id, name);

-- Verify the data was inserted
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
FROM public.tees t
JOIN public.courses c ON t.course_id = c.id
WHERE c.name ILIKE '%Great Blue%' OR c.name ILIKE '%Greenback%'
ORDER BY c.name, t.slope DESC;
