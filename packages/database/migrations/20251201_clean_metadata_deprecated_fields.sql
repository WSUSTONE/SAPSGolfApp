-- Migration: Clean deprecated fields from tournament_session_matches metadata
-- Date: 2025-12-01
-- Description: Removes deprecated handicap-related fields from player metadata in tournament_session_matches.
--              These fields are now calculated at runtime from tournament_players.index_override and tees table.
--
-- Deprecated fields being removed from home_players and away_players arrays:
--   - tee_name (now looked up from tees table by tee_id)
--   - handicap (now calculated at runtime)
--   - index (now fetched from tournament_players.index_override)
--   - adjusted_index (now calculated at runtime from index and match format)
--   - adjustment_percentage (now determined by match format)
--
-- Fields being preserved:
--   - tournament_player_id (player identification)
--   - player_id (player identification)
--   - name (display name cache)
--   - tee_id (needed to look up tee data)

-- Update all tournament_session_matches to clean the metadata
UPDATE tournament_session_matches
SET metadata = jsonb_set(
  jsonb_set(
    metadata,
    '{home_players}',
    COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'tournament_player_id', player->>'tournament_player_id',
            'player_id', player->>'player_id',
            'name', player->>'name',
            'tee_id', player->>'tee_id'
          )
        )
        FROM jsonb_array_elements(metadata->'home_players') AS player
      ),
      '[]'::jsonb
    )
  ),
  '{away_players}',
  COALESCE(
    (
      SELECT jsonb_agg(
        jsonb_build_object(
          'tournament_player_id', player->>'tournament_player_id',
          'player_id', player->>'player_id',
          'name', player->>'name',
          'tee_id', player->>'tee_id'
        )
      )
      FROM jsonb_array_elements(metadata->'away_players') AS player
    ),
    '[]'::jsonb
  )
)
WHERE metadata IS NOT NULL
  AND (
    metadata->'home_players' IS NOT NULL 
    OR metadata->'away_players' IS NOT NULL
  );

-- Log the number of records updated
DO $$
DECLARE
  updated_count INTEGER;
BEGIN
  GET DIAGNOSTICS updated_count = ROW_COUNT;
  RAISE NOTICE 'Cleaned metadata for % tournament_session_matches records', updated_count;
END $$;
