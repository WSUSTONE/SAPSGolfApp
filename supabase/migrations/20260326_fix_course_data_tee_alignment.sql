-- =============================================================================
-- Fix course_data tee_id alignment for Herron Lakes 2026 courses
--
-- Problem: herron_lakes_new_courses.sql inserted BOTH Men's and Women's tee rows
-- with the same name (BURGUNDY, BLUE, GREY) and no unique constraint, creating
-- duplicates. Our course_data migrations used name-only lookup and may have
-- grabbed the Women's UUID. The season_tee_mappings holds the correct (Men's)
-- UUIDs that player_matches.player_tee_id references.
--
-- Fix: Rebuild course_data using tee_ids from season_tee_mappings for
-- position-group tees, and slope-based Men's lookup for GREEN/WHITE.
-- =============================================================================

DO $$
DECLARE
  v_season_id           uuid;
  v_great_blue_id       uuid;
  v_greenback_id        uuid;

  -- Great Blue tee IDs from season_tee_mappings
  v_gb_burgundy_id      uuid;
  v_gb_blue_id          uuid;
  v_gb_grey_id          uuid;
  v_gb_green_id         uuid;
  v_gb_white_id         uuid;

  -- Greenback tee IDs from season_tee_mappings
  v_gn_burgundy_id      uuid;
  v_gn_blue_id          uuid;
  v_gn_grey_id          uuid;
  v_gn_green_id         uuid;
  v_gn_white_id         uuid;
BEGIN
  -- Active season
  SELECT id INTO v_season_id FROM public.seasons WHERE is_active = true LIMIT 1;
  IF v_season_id IS NULL THEN
    RAISE EXCEPTION 'No active season found';
  END IF;

  -- Course IDs
  SELECT id INTO v_great_blue_id FROM public.courses WHERE name ILIKE '%Great Blue (2026)%' LIMIT 1;
  SELECT id INTO v_greenback_id  FROM public.courses WHERE name ILIKE '%Greenback (2026)%'  LIMIT 1;

  IF v_great_blue_id IS NULL OR v_greenback_id IS NULL THEN
    RAISE EXCEPTION 'One or both 2026 courses not found';
  END IF;

  -- -------------------------------------------------------------------------
  -- Get the authoritative tee IDs from season_tee_mappings (position groups 1+2)
  -- and add_senior_tee_mappings (which added BLUE to group 1 and GREY to group 2)
  -- Great Blue: group 1 = BURGUNDY (default), group 2 = BLUE (default)
  -- -------------------------------------------------------------------------
  SELECT stm.tee_id INTO v_gb_burgundy_id
  FROM public.season_tee_mappings stm
  JOIN public.tees t ON t.id = stm.tee_id
  WHERE stm.season_id = v_season_id
    AND stm.course_id = v_great_blue_id
    AND t.name = 'BURGUNDY'
  LIMIT 1;

  SELECT stm.tee_id INTO v_gb_blue_id
  FROM public.season_tee_mappings stm
  JOIN public.tees t ON t.id = stm.tee_id
  WHERE stm.season_id = v_season_id
    AND stm.course_id = v_great_blue_id
    AND t.name = 'BLUE'
  LIMIT 1;

  SELECT stm.tee_id INTO v_gb_grey_id
  FROM public.season_tee_mappings stm
  JOIN public.tees t ON t.id = stm.tee_id
  WHERE stm.season_id = v_season_id
    AND stm.course_id = v_great_blue_id
    AND t.name = 'GREY'
  LIMIT 1;

  -- GREEN and WHITE are men-only so any match by slope is unambiguous
  SELECT id INTO v_gb_green_id FROM public.tees
  WHERE course_id = v_great_blue_id AND name = 'GREEN'
  ORDER BY slope DESC LIMIT 1;  -- GREEN only has one row (men's)

  SELECT id INTO v_gb_white_id FROM public.tees
  WHERE course_id = v_great_blue_id AND name = 'WHITE'
  ORDER BY created_at ASC LIMIT 1;  -- take oldest (Men's was inserted first)

  -- Greenback tee IDs
  SELECT stm.tee_id INTO v_gn_burgundy_id
  FROM public.season_tee_mappings stm
  JOIN public.tees t ON t.id = stm.tee_id
  WHERE stm.season_id = v_season_id
    AND stm.course_id = v_greenback_id
    AND t.name = 'BURGUNDY'
  LIMIT 1;

  SELECT stm.tee_id INTO v_gn_blue_id
  FROM public.season_tee_mappings stm
  JOIN public.tees t ON t.id = stm.tee_id
  WHERE stm.season_id = v_season_id
    AND stm.course_id = v_greenback_id
    AND t.name = 'BLUE'
  LIMIT 1;

  SELECT stm.tee_id INTO v_gn_grey_id
  FROM public.season_tee_mappings stm
  JOIN public.tees t ON t.id = stm.tee_id
  WHERE stm.season_id = v_season_id
    AND stm.course_id = v_greenback_id
    AND t.name = 'GREY'
  LIMIT 1;

  SELECT id INTO v_gn_green_id FROM public.tees
  WHERE course_id = v_greenback_id AND name = 'GREEN'
  ORDER BY slope DESC LIMIT 1;

  SELECT id INTO v_gn_white_id FROM public.tees
  WHERE course_id = v_greenback_id AND name = 'WHITE'
  ORDER BY created_at ASC LIMIT 1;

  -- Validate we found the key tees
  IF v_gb_burgundy_id IS NULL OR v_gb_blue_id IS NULL THEN
    RAISE EXCEPTION 'Could not find Great Blue BURGUNDY/BLUE tee IDs in season_tee_mappings. Run herron_lakes_season_mappings_setup first.';
  END IF;
  IF v_gn_burgundy_id IS NULL OR v_gn_blue_id IS NULL THEN
    RAISE EXCEPTION 'Could not find Greenback BURGUNDY/BLUE tee IDs in season_tee_mappings. Run herron_lakes_season_mappings_setup first.';
  END IF;

  RAISE NOTICE 'Great Blue tees — BURGUNDY: %, BLUE: %, GREY: %, GREEN: %, WHITE: %',
    v_gb_burgundy_id, v_gb_blue_id, v_gb_grey_id, v_gb_green_id, v_gb_white_id;
  RAISE NOTICE 'Greenback tees — BURGUNDY: %, BLUE: %, GREY: %, GREEN: %, WHITE: %',
    v_gn_burgundy_id, v_gn_blue_id, v_gn_grey_id, v_gn_green_id, v_gn_white_id;

  -- -------------------------------------------------------------------------
  -- Rebuild course_data for Great Blue (2026)
  -- -------------------------------------------------------------------------
  DELETE FROM public.course_data WHERE course_id = v_great_blue_id;

  -- Par: 4,5,4,3,5,3,4,4,4 | 4,3,5,4,4,3,4,5,4 = 72
  -- SI:  7,1,15,11,9,17,13,3,5 | 14,16,4,10,18,12,2,8,6

  -- GREEN
  IF v_gb_green_id IS NOT NULL THEN
    INSERT INTO public.course_data (id, course_id, tee_id, course, hole_number, par, yardage, stroke_index, created_at, updated_at)
    SELECT gen_random_uuid(), v_great_blue_id, v_gb_green_id, 'Herron Lakes - Great Blue (2026)', h, p, y, si, NOW(), NOW()
    FROM unnest(
      ARRAY[ 1,  2,  3,  4,  5,  6,  7,  8,  9, 10, 11, 12, 13, 14, 15, 16, 17, 18],
      ARRAY[ 4,  5,  4,  3,  5,  3,  4,  4,  4,  4,  3,  5,  4,  4,  3,  4,  5,  4],
      ARRAY[409,568,330,168,565,200,399,447,432,412,207,551,443,377,182,400,508,410],
      ARRAY[ 7,  1, 15, 11,  9, 17, 13,  3,  5, 14, 16,  4, 10, 18, 12,  2,  8,  6]
    ) AS t(h, p, y, si);
  END IF;

  -- BURGUNDY
  INSERT INTO public.course_data (id, course_id, tee_id, course, hole_number, par, yardage, stroke_index, created_at, updated_at)
  SELECT gen_random_uuid(), v_great_blue_id, v_gb_burgundy_id, 'Herron Lakes - Great Blue (2026)', h, p, y, si, NOW(), NOW()
  FROM unnest(
    ARRAY[ 1,  2,  3,  4,  5,  6,  7,  8,  9, 10, 11, 12, 13, 14, 15, 16, 17, 18],
    ARRAY[ 4,  5,  4,  3,  5,  3,  4,  4,  4,  4,  3,  5,  4,  4,  3,  4,  5,  4],
    ARRAY[377,505,309,150,522,177,381,405,404,389,184,510,435,349,171,375,485,382],
    ARRAY[ 7,  1, 15, 11,  9, 17, 13,  3,  5, 14, 16,  4, 10, 18, 12,  2,  8,  6]
  ) AS t(h, p, y, si);

  -- BLUE
  INSERT INTO public.course_data (id, course_id, tee_id, course, hole_number, par, yardage, stroke_index, created_at, updated_at)
  SELECT gen_random_uuid(), v_great_blue_id, v_gb_blue_id, 'Herron Lakes - Great Blue (2026)', h, p, y, si, NOW(), NOW()
  FROM unnest(
    ARRAY[ 1,  2,  3,  4,  5,  6,  7,  8,  9, 10, 11, 12, 13, 14, 15, 16, 17, 18],
    ARRAY[ 4,  5,  4,  3,  5,  3,  4,  4,  4,  4,  3,  5,  4,  4,  3,  4,  5,  4],
    ARRAY[347,464,288,126,478,139,347,368,365,369,172,466,400,305,150,344,466,365],
    ARRAY[ 7,  1, 15, 11,  9, 17, 13,  3,  5, 14, 16,  4, 10, 18, 12,  2,  8,  6]
  ) AS t(h, p, y, si);

  -- GREY (may be NULL if no senior mapping exists yet)
  IF v_gb_grey_id IS NOT NULL THEN
    INSERT INTO public.course_data (id, course_id, tee_id, course, hole_number, par, yardage, stroke_index, created_at, updated_at)
    SELECT gen_random_uuid(), v_great_blue_id, v_gb_grey_id, 'Herron Lakes - Great Blue (2026)', h, p, y, si, NOW(), NOW()
    FROM unnest(
      ARRAY[ 1,  2,  3,  4,  5,  6,  7,  8,  9, 10, 11, 12, 13, 14, 15, 16, 17, 18],
      ARRAY[ 4,  5,  4,  3,  5,  3,  4,  4,  4,  4,  3,  5,  4,  4,  3,  4,  5,  4],
      ARRAY[310,437,260,113,432,102,300,341,286,348,141,406,341,271,120,279,433,342],
      ARRAY[ 7,  1, 15, 11,  9, 17, 13,  3,  5, 14, 16,  4, 10, 18, 12,  2,  8,  6]
    ) AS t(h, p, y, si);
  END IF;

  -- WHITE
  IF v_gb_white_id IS NOT NULL THEN
    INSERT INTO public.course_data (id, course_id, tee_id, course, hole_number, par, yardage, stroke_index, created_at, updated_at)
    SELECT gen_random_uuid(), v_great_blue_id, v_gb_white_id, 'Herron Lakes - Great Blue (2026)', h, p, y, si, NOW(), NOW()
    FROM unnest(
      ARRAY[ 1,  2,  3,  4,  5,  6,  7,  8,  9, 10, 11, 12, 13, 14, 15, 16, 17, 18],
      ARRAY[ 4,  5,  4,  3,  5,  3,  4,  4,  4,  4,  3,  5,  4,  4,  3,  4,  5,  4],
      ARRAY[201,334,189, 89,354, 94,226,253,237,269,130,348,251,194,111,192,322,234],
      ARRAY[ 7,  1, 15, 11,  9, 17, 13,  3,  5, 14, 16,  4, 10, 18, 12,  2,  8,  6]
    ) AS t(h, p, y, si);
  END IF;

  -- -------------------------------------------------------------------------
  -- Rebuild course_data for Greenback (2026)
  -- -------------------------------------------------------------------------
  DELETE FROM public.course_data WHERE course_id = v_greenback_id;

  -- Par: 5,4,3,4,5,4,3,4,4 | 5,4,4,5,3,4,3,4,4 = 72
  -- SI:  1,11,15,5,3,7,17,9,13 | 4,10,8,2,18,14,16,12,6

  -- GREEN
  IF v_gn_green_id IS NOT NULL THEN
    INSERT INTO public.course_data (id, course_id, tee_id, course, hole_number, par, yardage, stroke_index, created_at, updated_at)
    SELECT gen_random_uuid(), v_greenback_id, v_gn_green_id, 'Herron Lakes - Greenback (2026)', h, p, y, si, NOW(), NOW()
    FROM unnest(
      ARRAY[ 1,  2,  3,  4,  5,  6,  7,  8,  9, 10, 11, 12, 13, 14, 15, 16, 17, 18],
      ARRAY[ 5,  4,  3,  4,  5,  4,  3,  4,  4,  5,  4,  4,  5,  3,  4,  3,  4,  4],
      ARRAY[535,406,174,369,506,396,213,375,396,494,397,421,506,201,323,178,351,371],
      ARRAY[ 1, 11, 15,  5,  3,  7, 17,  9, 13,  4, 10,  8,  2, 18, 14, 16, 12,  6]
    ) AS t(h, p, y, si);
  END IF;

  -- BURGUNDY
  INSERT INTO public.course_data (id, course_id, tee_id, course, hole_number, par, yardage, stroke_index, created_at, updated_at)
  SELECT gen_random_uuid(), v_greenback_id, v_gn_burgundy_id, 'Herron Lakes - Greenback (2026)', h, p, y, si, NOW(), NOW()
  FROM unnest(
    ARRAY[ 1,  2,  3,  4,  5,  6,  7,  8,  9, 10, 11, 12, 13, 14, 15, 16, 17, 18],
    ARRAY[ 5,  4,  3,  4,  5,  4,  3,  4,  4,  5,  4,  4,  5,  3,  4,  3,  4,  4],
    ARRAY[517,381,144,335,487,365,201,350,384,460,388,359,483,191,301,144,335,357],
    ARRAY[ 1, 11, 15,  5,  3,  7, 17,  9, 13,  4, 10,  8,  2, 18, 14, 16, 12,  6]
  ) AS t(h, p, y, si);

  -- BLUE
  INSERT INTO public.course_data (id, course_id, tee_id, course, hole_number, par, yardage, stroke_index, created_at, updated_at)
  SELECT gen_random_uuid(), v_greenback_id, v_gn_blue_id, 'Herron Lakes - Greenback (2026)', h, p, y, si, NOW(), NOW()
  FROM unnest(
    ARRAY[ 1,  2,  3,  4,  5,  6,  7,  8,  9, 10, 11, 12, 13, 14, 15, 16, 17, 18],
    ARRAY[ 5,  4,  3,  4,  5,  4,  3,  4,  4,  5,  4,  4,  5,  3,  4,  3,  4,  4],
    ARRAY[482,367,123,319,456,349,176,336,358,448,357,336,445,163,286,128,306,340],
    ARRAY[ 1, 11, 15,  5,  3,  7, 17,  9, 13,  4, 10,  8,  2, 18, 14, 16, 12,  6]
  ) AS t(h, p, y, si);

  -- GREY
  IF v_gn_grey_id IS NOT NULL THEN
    INSERT INTO public.course_data (id, course_id, tee_id, course, hole_number, par, yardage, stroke_index, created_at, updated_at)
    SELECT gen_random_uuid(), v_greenback_id, v_gn_grey_id, 'Herron Lakes - Greenback (2026)', h, p, y, si, NOW(), NOW()
    FROM unnest(
      ARRAY[ 1,  2,  3,  4,  5,  6,  7,  8,  9, 10, 11, 12, 13, 14, 15, 16, 17, 18],
      ARRAY[ 5,  4,  3,  4,  5,  4,  3,  4,  4,  5,  4,  4,  5,  3,  4,  3,  4,  4],
      ARRAY[464,340,102,272,426,298,142,304,340,413,343,314,385,147,273, 97,277,327],
      ARRAY[ 1, 11, 15,  5,  3,  7, 17,  9, 13,  4, 10,  8,  2, 18, 14, 16, 12,  6]
    ) AS t(h, p, y, si);
  END IF;

  -- WHITE
  IF v_gn_white_id IS NOT NULL THEN
    INSERT INTO public.course_data (id, course_id, tee_id, course, hole_number, par, yardage, stroke_index, created_at, updated_at)
    SELECT gen_random_uuid(), v_greenback_id, v_gn_white_id, 'Herron Lakes - Greenback (2026)', h, p, y, si, NOW(), NOW()
    FROM unnest(
      ARRAY[ 1,  2,  3,  4,  5,  6,  7,  8,  9, 10, 11, 12, 13, 14, 15, 16, 17, 18],
      ARRAY[ 5,  4,  3,  4,  5,  4,  3,  4,  4,  5,  4,  4,  5,  3,  4,  3,  4,  4],
      ARRAY[330,256, 99,216,281,196, 84,209,252,289,213,270,328, 98,237, 76,187,256],
      ARRAY[ 1, 11, 15,  5,  3,  7, 17,  9, 13,  4, 10,  8,  2, 18, 14, 16, 12,  6]
    ) AS t(h, p, y, si);
  END IF;

  RAISE NOTICE 'course_data rebuilt for both 2026 courses using season_tee_mappings tee IDs';
END $$;

-- Verify: check course_data tee_ids match season_tee_mappings
SELECT
  c.name AS course_name,
  t.name AS tee_name,
  stm.position_group,
  COUNT(cd.id) AS hole_count,
  CASE WHEN COUNT(cd.id) = 18 THEN 'OK' ELSE 'MISSING HOLES' END AS status
FROM public.season_tee_mappings stm
JOIN public.courses c ON c.id = stm.course_id
JOIN public.tees t ON t.id = stm.tee_id
LEFT JOIN public.course_data cd ON cd.tee_id = stm.tee_id AND cd.course_id = stm.course_id
JOIN public.seasons s ON s.id = stm.season_id AND s.is_active = true
WHERE c.name ILIKE '%(2026)%'
GROUP BY c.name, t.name, stm.position_group
ORDER BY c.name, stm.position_group;
