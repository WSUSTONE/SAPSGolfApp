-- Fix course assignments and tee metadata for 2025 Bandon tournament
-- Day 1 Session 1  -> Bandon Dunes
-- Day 2 Session 1  -> Pacific Dunes
-- Day 3 Session 1  -> Old Macdonald
-- Day 4 Session 1  -> Bandon Trails

DO $$
DECLARE
  bandon_tournament_id uuid;
  bandon_dunes_id uuid;
  pacific_dunes_id uuid;
  old_mac_id uuid;
  bandon_trails_id uuid;
  record RECORD;
BEGIN
  SELECT id INTO bandon_tournament_id FROM tournaments WHERE name ILIKE '%Bandon%' ORDER BY created_at DESC LIMIT 1;
  IF bandon_tournament_id IS NULL THEN
    RAISE NOTICE 'No Bandon tournament found. Skipping migration.';
    RETURN;
  END IF;

  SELECT id INTO bandon_dunes_id FROM courses WHERE name = 'Bandon Dunes';
  SELECT id INTO pacific_dunes_id FROM courses WHERE name = 'Pacific Dunes';
  SELECT id INTO old_mac_id FROM courses WHERE name IN ('Old Mac', 'Old Macdonald', 'Old MacDonald') ORDER BY name LIMIT 1;
  SELECT id INTO bandon_trails_id FROM courses WHERE name = 'Bandon Trails';

  -- Update tournament day course assignments
  UPDATE tournament_days
  SET course_id = CASE day_number
      WHEN 1 THEN bandon_dunes_id
      WHEN 2 THEN pacific_dunes_id
      WHEN 3 THEN old_mac_id
      WHEN 4 THEN bandon_trails_id
      ELSE course_id
    END
  WHERE tournament_id = bandon_tournament_id
    AND day_number BETWEEN 1 AND 4;

  -- Update sessions to inherit the new course assignments
  UPDATE tournament_sessions ts
  SET course_id = td.course_id
  FROM tournament_days td
  WHERE ts.tournament_day_id = td.id
    AND td.tournament_id = bandon_tournament_id
    AND td.course_id IS NOT NULL;

  -- Update matches to inherit the session course assignment
  UPDATE tournament_session_matches tsm
  SET course_id = ts.course_id
  FROM tournament_sessions ts
  WHERE tsm.tournament_session_id = ts.id
    AND ts.course_id IS NOT NULL
    AND tsm.tournament_id = bandon_tournament_id;

  -- Align tee metadata with the new course assignments
  FOR record IN
    SELECT tsm.id,
           tsm.metadata,
           tsm.course_id
    FROM tournament_session_matches tsm
    WHERE tsm.tournament_id = bandon_tournament_id
      AND tsm.course_id IS NOT NULL
  LOOP
    UPDATE tournament_session_matches
    SET metadata = jsonb_set(
      jsonb_set(record.metadata, '{home_players}', (
        SELECT COALESCE(jsonb_agg(
          elem || jsonb_build_object(
            'tee_id', COALESCE(to_jsonb(tee.id::text), elem->'tee_id'),
            'tee_slope', COALESCE(to_jsonb(tee.slope), elem->'tee_slope'),
            'tee_rating', COALESCE(to_jsonb(tee.rating), elem->'tee_rating')
          )
        ), '[]'::jsonb)
        FROM jsonb_array_elements(COALESCE(record.metadata->'home_players', '[]'::jsonb)) elem
        LEFT JOIN tees tee ON tee.course_id = record.course_id AND tee.name = elem->>'tee_name'
      ), true),
      '{away_players}', (
        SELECT COALESCE(jsonb_agg(
          elem || jsonb_build_object(
            'tee_id', COALESCE(to_jsonb(tee.id::text), elem->'tee_id'),
            'tee_slope', COALESCE(to_jsonb(tee.slope), elem->'tee_slope'),
            'tee_rating', COALESCE(to_jsonb(tee.rating), elem->'tee_rating')
          )
        ), '[]'::jsonb)
        FROM jsonb_array_elements(COALESCE(record.metadata->'away_players', '[]'::jsonb)) elem
        LEFT JOIN tees tee ON tee.course_id = record.course_id AND tee.name = elem->>'tee_name'
      ), true)
    WHERE id = record.id;
  END LOOP;
END $$;
