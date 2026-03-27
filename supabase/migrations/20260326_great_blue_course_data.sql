-- =============================================================================
-- Populate course_data: Herron Lakes - Great Blue (2026)
-- Men's tees only: GREEN/BURGUNDY/BLUE/GREY/WHITE
-- Par 72 (36 front / 36 back)
-- Women's tee stroke indexes deferred for a future migration
-- =============================================================================

DO $$
DECLARE
  v_course_id         uuid;
  v_green_men_id    uuid;
  v_burgundy_men_id uuid;
  v_blue_men_id     uuid;
  v_grey_men_id     uuid;
  v_white_men_id    uuid;
BEGIN
  SELECT id INTO v_course_id FROM public.courses
  WHERE name ILIKE '%Great Blue (2026)%' LIMIT 1;
  IF v_course_id IS NULL THEN
    RAISE EXCEPTION 'Course "Herron Lakes - Great Blue (2026)" not found';
  END IF;

  -- Look up tee IDs by name only — (course_id, name) is unique per tees_course_name_unique constraint
  SELECT id INTO v_green_men_id    FROM public.tees WHERE course_id = v_course_id AND name = 'GREEN';
  SELECT id INTO v_burgundy_men_id FROM public.tees WHERE course_id = v_course_id AND name = 'BURGUNDY';
  SELECT id INTO v_blue_men_id     FROM public.tees WHERE course_id = v_course_id AND name = 'BLUE';
  SELECT id INTO v_grey_men_id     FROM public.tees WHERE course_id = v_course_id AND name = 'GREY';
  SELECT id INTO v_white_men_id    FROM public.tees WHERE course_id = v_course_id AND name = 'WHITE';

  IF v_burgundy_men_id IS NULL OR v_blue_men_id IS NULL OR v_grey_men_id IS NULL THEN
    RAISE EXCEPTION 'One or more required tees not found for Great Blue (2026). Check tees table.';
  END IF;

  -- Clear any existing hole data for this course
  DELETE FROM public.course_data WHERE course_id = v_course_id;

  -- -------------------------------------------------------------------------
  -- Par:       H1  H2  H3  H4  H5  H6  H7  H8  H9 | H10 H11 H12 H13 H14 H15 H16 H17 H18
  --             4   5   4   3   5   3   4   4   4  |  4   3   5   4   4   3   4   5   4  = 72
  -- Men SI:     7   1  15  11   9  17  13   3   5  | 14  16   4  10  18  12   2   8   6
  -- Women SI:   9   3  13  17   1  15  11   5   7  | 12  16   2   8  14  18   6   4  10
  -- -------------------------------------------------------------------------

  -- GREEN (Men only — no women's GREEN tee)
  INSERT INTO public.course_data (id, course_id, tee_id, course, hole_number, par, yardage, stroke_index, created_at, updated_at)
  SELECT gen_random_uuid(), v_course_id, v_green_men_id, 'Herron Lakes - Great Blue (2026)', h, p, y, si, NOW(), NOW()
  FROM unnest(
    ARRAY[ 1,  2,  3,  4,  5,  6,  7,  8,  9, 10, 11, 12, 13, 14, 15, 16, 17, 18],
    ARRAY[ 4,  5,  4,  3,  5,  3,  4,  4,  4,  4,  3,  5,  4,  4,  3,  4,  5,  4],
    ARRAY[409,568,330,168,565,200,399,447,432,412,207,551,443,377,182,400,508,410],
    ARRAY[ 7,  1, 15, 11,  9, 17, 13,  3,  5, 14, 16,  4, 10, 18, 12,  2,  8,  6]
  ) AS t(h, p, y, si);

  -- BURGUNDY (Men)
  INSERT INTO public.course_data (id, course_id, tee_id, course, hole_number, par, yardage, stroke_index, created_at, updated_at)
  SELECT gen_random_uuid(), v_course_id, v_burgundy_men_id, 'Herron Lakes - Great Blue (2026)', h, p, y, si, NOW(), NOW()
  FROM unnest(
    ARRAY[ 1,  2,  3,  4,  5,  6,  7,  8,  9, 10, 11, 12, 13, 14, 15, 16, 17, 18],
    ARRAY[ 4,  5,  4,  3,  5,  3,  4,  4,  4,  4,  3,  5,  4,  4,  3,  4,  5,  4],
    ARRAY[377,505,309,150,522,177,381,405,404,389,184,510,435,349,171,375,485,382],
    ARRAY[ 7,  1, 15, 11,  9, 17, 13,  3,  5, 14, 16,  4, 10, 18, 12,  2,  8,  6]
  ) AS t(h, p, y, si);

  -- BLUE (Men)
  INSERT INTO public.course_data (id, course_id, tee_id, course, hole_number, par, yardage, stroke_index, created_at, updated_at)
  SELECT gen_random_uuid(), v_course_id, v_blue_men_id, 'Herron Lakes - Great Blue (2026)', h, p, y, si, NOW(), NOW()
  FROM unnest(
    ARRAY[ 1,  2,  3,  4,  5,  6,  7,  8,  9, 10, 11, 12, 13, 14, 15, 16, 17, 18],
    ARRAY[ 4,  5,  4,  3,  5,  3,  4,  4,  4,  4,  3,  5,  4,  4,  3,  4,  5,  4],
    ARRAY[347,464,288,126,478,139,347,368,365,369,172,466,400,305,150,344,466,365],
    ARRAY[ 7,  1, 15, 11,  9, 17, 13,  3,  5, 14, 16,  4, 10, 18, 12,  2,  8,  6]
  ) AS t(h, p, y, si);

  -- GREY (Men)
  INSERT INTO public.course_data (id, course_id, tee_id, course, hole_number, par, yardage, stroke_index, created_at, updated_at)
  SELECT gen_random_uuid(), v_course_id, v_grey_men_id, 'Herron Lakes - Great Blue (2026)', h, p, y, si, NOW(), NOW()
  FROM unnest(
    ARRAY[ 1,  2,  3,  4,  5,  6,  7,  8,  9, 10, 11, 12, 13, 14, 15, 16, 17, 18],
    ARRAY[ 4,  5,  4,  3,  5,  3,  4,  4,  4,  4,  3,  5,  4,  4,  3,  4,  5,  4],
    ARRAY[310,437,260,113,432,102,300,341,286,348,141,406,341,271,120,279,433,342],
    ARRAY[ 7,  1, 15, 11,  9, 17, 13,  3,  5, 14, 16,  4, 10, 18, 12,  2,  8,  6]
  ) AS t(h, p, y, si);

  -- WHITE (Men)
  INSERT INTO public.course_data (id, course_id, tee_id, course, hole_number, par, yardage, stroke_index, created_at, updated_at)
  SELECT gen_random_uuid(), v_course_id, v_white_men_id, 'Herron Lakes - Great Blue (2026)', h, p, y, si, NOW(), NOW()
  FROM unnest(
    ARRAY[ 1,  2,  3,  4,  5,  6,  7,  8,  9, 10, 11, 12, 13, 14, 15, 16, 17, 18],
    ARRAY[ 4,  5,  4,  3,  5,  3,  4,  4,  4,  4,  3,  5,  4,  4,  3,  4,  5,  4],
    ARRAY[201,334,189, 89,354, 94,226,253,237,269,130,348,251,194,111,192,322,234],
    ARRAY[ 7,  1, 15, 11,  9, 17, 13,  3,  5, 14, 16,  4, 10, 18, 12,  2,  8,  6]
  ) AS t(h, p, y, si);

  RAISE NOTICE 'Inserted course_data for Herron Lakes - Great Blue (2026): 5 men''s tees x 18 holes = 90 records';
END $$;
