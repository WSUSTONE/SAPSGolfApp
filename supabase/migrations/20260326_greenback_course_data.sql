-- =============================================================================
-- Populate course_data: Herron Lakes - Greenback (2026)
-- Men's tees only: GREEN/BURGUNDY/BLUE/GREY/WHITE
-- Par 72 (36 front / 36 back)
-- Women's tee stroke indexes deferred for a future migration
-- =============================================================================

DO $$
DECLARE
  v_course_id       uuid;
  v_green_men_id    uuid;
  v_burgundy_men_id uuid;
  v_blue_men_id     uuid;
  v_grey_men_id     uuid;
  v_white_men_id    uuid;
BEGIN
  SELECT id INTO v_course_id FROM public.courses
  WHERE name ILIKE '%Greenback (2026)%' LIMIT 1;
  IF v_course_id IS NULL THEN
    RAISE EXCEPTION 'Course "Herron Lakes - Greenback (2026)" not found';
  END IF;

  -- Look up tee IDs by name only — (course_id, name) is unique per tees_course_name_unique constraint
  SELECT id INTO v_green_men_id    FROM public.tees WHERE course_id = v_course_id AND name = 'GREEN';
  SELECT id INTO v_burgundy_men_id FROM public.tees WHERE course_id = v_course_id AND name = 'BURGUNDY';
  SELECT id INTO v_blue_men_id     FROM public.tees WHERE course_id = v_course_id AND name = 'BLUE';
  SELECT id INTO v_grey_men_id     FROM public.tees WHERE course_id = v_course_id AND name = 'GREY';
  SELECT id INTO v_white_men_id    FROM public.tees WHERE course_id = v_course_id AND name = 'WHITE';

  IF v_burgundy_men_id IS NULL OR v_blue_men_id IS NULL OR v_grey_men_id IS NULL THEN
    RAISE EXCEPTION 'One or more required tees not found for Greenback (2026). Check tees table.';
  END IF;

  -- Clear any existing hole data for this course
  DELETE FROM public.course_data WHERE course_id = v_course_id;

  -- -------------------------------------------------------------------------
  -- Par:       H1  H2  H3  H4  H5  H6  H7  H8  H9 | H10 H11 H12 H13 H14 H15 H16 H17 H18
  --             5   4   3   4   5   4   3   4   4  |  5   4   4   5   3   4   3   4   4  = 72
  -- Men SI:     1  11  15   5   3   7  17   9  13  |  4  10   8   2  18  14  16  12   6
  -- Women SI:   5  11   9  15   1   7  17  13   3  |  6  14  12   2  18   8  10  16   4
  -- -------------------------------------------------------------------------

  -- GREEN (Men only — no women's GREEN tee)
  INSERT INTO public.course_data (id, course_id, tee_id, course, hole_number, par, yardage, stroke_index, created_at, updated_at)
  SELECT gen_random_uuid(), v_course_id, v_green_men_id, 'Herron Lakes - Greenback (2026)', h, p, y, si, NOW(), NOW()
  FROM unnest(
    ARRAY[ 1,  2,  3,  4,  5,  6,  7,  8,  9, 10, 11, 12, 13, 14, 15, 16, 17, 18],
    ARRAY[ 5,  4,  3,  4,  5,  4,  3,  4,  4,  5,  4,  4,  5,  3,  4,  3,  4,  4],
    ARRAY[535,406,174,369,506,396,213,375,396,494,397,421,506,201,323,178,351,371],
    ARRAY[ 1, 11, 15,  5,  3,  7, 17,  9, 13,  4, 10,  8,  2, 18, 14, 16, 12,  6]
  ) AS t(h, p, y, si);

  -- BURGUNDY (Men)
  INSERT INTO public.course_data (id, course_id, tee_id, course, hole_number, par, yardage, stroke_index, created_at, updated_at)
  SELECT gen_random_uuid(), v_course_id, v_burgundy_men_id, 'Herron Lakes - Greenback (2026)', h, p, y, si, NOW(), NOW()
  FROM unnest(
    ARRAY[ 1,  2,  3,  4,  5,  6,  7,  8,  9, 10, 11, 12, 13, 14, 15, 16, 17, 18],
    ARRAY[ 5,  4,  3,  4,  5,  4,  3,  4,  4,  5,  4,  4,  5,  3,  4,  3,  4,  4],
    ARRAY[517,381,144,335,487,365,201,350,384,460,388,359,483,191,301,144,335,357],
    ARRAY[ 1, 11, 15,  5,  3,  7, 17,  9, 13,  4, 10,  8,  2, 18, 14, 16, 12,  6]
  ) AS t(h, p, y, si);

  -- BLUE (Men)
  INSERT INTO public.course_data (id, course_id, tee_id, course, hole_number, par, yardage, stroke_index, created_at, updated_at)
  SELECT gen_random_uuid(), v_course_id, v_blue_men_id, 'Herron Lakes - Greenback (2026)', h, p, y, si, NOW(), NOW()
  FROM unnest(
    ARRAY[ 1,  2,  3,  4,  5,  6,  7,  8,  9, 10, 11, 12, 13, 14, 15, 16, 17, 18],
    ARRAY[ 5,  4,  3,  4,  5,  4,  3,  4,  4,  5,  4,  4,  5,  3,  4,  3,  4,  4],
    ARRAY[482,367,123,319,456,349,176,336,358,448,357,336,445,163,286,128,306,340],
    ARRAY[ 1, 11, 15,  5,  3,  7, 17,  9, 13,  4, 10,  8,  2, 18, 14, 16, 12,  6]
  ) AS t(h, p, y, si);

  -- GREY (Men)
  INSERT INTO public.course_data (id, course_id, tee_id, course, hole_number, par, yardage, stroke_index, created_at, updated_at)
  SELECT gen_random_uuid(), v_course_id, v_grey_men_id, 'Herron Lakes - Greenback (2026)', h, p, y, si, NOW(), NOW()
  FROM unnest(
    ARRAY[ 1,  2,  3,  4,  5,  6,  7,  8,  9, 10, 11, 12, 13, 14, 15, 16, 17, 18],
    ARRAY[ 5,  4,  3,  4,  5,  4,  3,  4,  4,  5,  4,  4,  5,  3,  4,  3,  4,  4],
    ARRAY[464,340,102,272,426,298,142,304,340,413,343,314,385,147,273, 97,277,327],
    ARRAY[ 1, 11, 15,  5,  3,  7, 17,  9, 13,  4, 10,  8,  2, 18, 14, 16, 12,  6]
  ) AS t(h, p, y, si);

  -- WHITE (Men only — no women's WHITE tee)
  INSERT INTO public.course_data (id, course_id, tee_id, course, hole_number, par, yardage, stroke_index, created_at, updated_at)
  SELECT gen_random_uuid(), v_course_id, v_white_men_id, 'Herron Lakes - Greenback (2026)', h, p, y, si, NOW(), NOW()
  FROM unnest(
    ARRAY[ 1,  2,  3,  4,  5,  6,  7,  8,  9, 10, 11, 12, 13, 14, 15, 16, 17, 18],
    ARRAY[ 5,  4,  3,  4,  5,  4,  3,  4,  4,  5,  4,  4,  5,  3,  4,  3,  4,  4],
    ARRAY[330,256, 99,216,281,196, 84,209,252,289,213,270,328, 98,237, 76,187,256],
    ARRAY[ 1, 11, 15,  5,  3,  7, 17,  9, 13,  4, 10,  8,  2, 18, 14, 16, 12,  6]
  ) AS t(h, p, y, si);

  RAISE NOTICE 'Inserted course_data for Herron Lakes - Greenback (2026): 5 men''s tees x 18 holes = 90 records';
END $$;
