-- One-off: give the SAPS courses map coordinates so the admin
-- "Fetch from OpenStreetMap" GPS import can find their holes.
-- Points come from OpenStreetMap (© OpenStreetMap contributors, ODbL):
-- the course's leisure=golf_course outline centre where one exists, otherwise
-- the centre of the course's mapped hole lines.
-- Only fills courses that have no coordinates yet, so it is safe to re-run.
-- The pre-2026 "Great Blue Course" / "Greenback Course" rows hold historical
-- data only and are left alone.

DO $$
DECLARE
  v_missing text;
BEGIN
  CREATE TEMP TABLE course_points (name text PRIMARY KEY, lat double precision, lng double precision) ON COMMIT DROP;
  INSERT INTO course_points VALUES
    ('Aspen Lakes Golf Course',        44.299047, -121.483149), -- way 842299502
    ('Bandon Dunes',                   43.189713, -124.395274), -- "Bandon Dunes Hole n" lines
    ('Bandon Trails',                  43.178152, -124.385573), -- way 362513476
    ('Hood River Golf & Country Club', 45.667344, -121.592057), -- way 1255781856 (9 holes mapped)
    ('Meadow Lakes Golf Club',         44.296622, -120.855167), -- way 202624709
    ('Old Macdonald',                  43.206138, -124.388397), -- unnamed holes in Bandon Dunes Golf Resort
    ('Pacific Dunes',                  43.199011, -124.393096), -- "Pacific Dunes Hole n" lines
    ('Tri-Mountain Golf Course',       45.833787, -122.686853); -- way 149674375

  SELECT string_agg(p.name, ', ') INTO v_missing
    FROM course_points p
   WHERE NOT EXISTS (SELECT 1 FROM public.courses c WHERE c.name = p.name);
  IF v_missing IS NOT NULL THEN
    RAISE EXCEPTION 'Courses not found: %; aborting', v_missing;
  END IF;

  UPDATE public.courses c
     SET latitude = p.lat, longitude = p.lng
    FROM course_points p
   WHERE c.name = p.name
     AND c.latitude IS NULL
     AND c.longitude IS NULL;
END $$;
