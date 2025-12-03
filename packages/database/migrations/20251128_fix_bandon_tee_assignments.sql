-- Normalize tee assignments for the 2025 Bandon tournament
-- All players use GREEN tees except Julie Thayer, who uses GOLD.

DO $$
DECLARE
  bandon_tournament_id uuid;
  rec RECORD;
  tee_green RECORD;
  tee_gold RECORD;
BEGIN
  SELECT id INTO bandon_tournament_id
  FROM tournaments
  WHERE name ILIKE '%Bandon%'
  ORDER BY created_at DESC
  LIMIT 1;

  IF bandon_tournament_id IS NULL THEN
    RAISE NOTICE 'No Bandon tournament found. Skipping tee normalization.';
    RETURN;
  END IF;

  FOR rec IN
    SELECT id, course_id, metadata
    FROM tournament_session_matches
    WHERE tournament_id = bandon_tournament_id
      AND course_id IS NOT NULL
  LOOP
    SELECT id, slope, rating INTO tee_green
    FROM tees
    WHERE course_id = rec.course_id
      AND UPPER(name) = 'GREEN'
    LIMIT 1;

    SELECT id, slope, rating INTO tee_gold
    FROM tees
    WHERE course_id = rec.course_id
      AND UPPER(name) = 'GOLD'
    LIMIT 1;

    UPDATE tournament_session_matches
    SET metadata = jsonb_set(
      jsonb_set(rec.metadata, '{home_players}', (
        SELECT COALESCE(jsonb_agg(
          elem || jsonb_build_object(
            'tee_name', CASE WHEN elem->>'name' = 'Julie Thayer' THEN 'GOLD' ELSE 'GREEN' END,
            'tee_id',
              CASE
                WHEN elem->>'name' = 'Julie Thayer' AND tee_gold.id IS NOT NULL THEN to_jsonb(tee_gold.id::text)
                WHEN elem->>'name' <> 'Julie Thayer' AND tee_green.id IS NOT NULL THEN to_jsonb(tee_green.id::text)
                ELSE elem->'tee_id'
              END,
            'tee_slope',
              CASE
                WHEN elem->>'name' = 'Julie Thayer' AND tee_gold.slope IS NOT NULL THEN to_jsonb(tee_gold.slope)
                WHEN elem->>'name' <> 'Julie Thayer' AND tee_green.slope IS NOT NULL THEN to_jsonb(tee_green.slope)
                ELSE elem->'tee_slope'
              END,
            'tee_rating',
              CASE
                WHEN elem->>'name' = 'Julie Thayer' AND tee_gold.rating IS NOT NULL THEN to_jsonb(tee_gold.rating)
                WHEN elem->>'name' <> 'Julie Thayer' AND tee_green.rating IS NOT NULL THEN to_jsonb(tee_green.rating)
                ELSE elem->'tee_rating'
              END
          )
        ), '[]'::jsonb)
        FROM jsonb_array_elements(COALESCE(rec.metadata->'home_players', '[]'::jsonb)) elem
      ), true),
      '{away_players}', (
        SELECT COALESCE(jsonb_agg(
          elem || jsonb_build_object(
            'tee_name', CASE WHEN elem->>'name' = 'Julie Thayer' THEN 'GOLD' ELSE 'GREEN' END,
            'tee_id',
              CASE
                WHEN elem->>'name' = 'Julie Thayer' AND tee_gold.id IS NOT NULL THEN to_jsonb(tee_gold.id::text)
                WHEN elem->>'name' <> 'Julie Thayer' AND tee_green.id IS NOT NULL THEN to_jsonb(tee_green.id::text)
                ELSE elem->'tee_id'
              END,
            'tee_slope',
              CASE
                WHEN elem->>'name' = 'Julie Thayer' AND tee_gold.slope IS NOT NULL THEN to_jsonb(tee_gold.slope)
                WHEN elem->>'name' <> 'Julie Thayer' AND tee_green.slope IS NOT NULL THEN to_jsonb(tee_green.slope)
                ELSE elem->'tee_slope'
              END,
            'tee_rating',
              CASE
                WHEN elem->>'name' = 'Julie Thayer' AND tee_gold.rating IS NOT NULL THEN to_jsonb(tee_gold.rating)
                WHEN elem->>'name' <> 'Julie Thayer' AND tee_green.rating IS NOT NULL THEN to_jsonb(tee_green.rating)
                ELSE elem->'tee_rating'
              END
          )
        ), '[]'::jsonb)
        FROM jsonb_array_elements(COALESCE(rec.metadata->'away_players', '[]'::jsonb)) elem
      ), true)
    WHERE id = rec.id;
  END LOOP;
END $$;
