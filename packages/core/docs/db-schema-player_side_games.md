# player_side_games Table

Stores player participation in side games (pot game and KP game) on a per-season basis.

## Schema

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| player_id | uuid | NO | | Foreign key to players.id |
| season_id | uuid | NO | | Foreign key to seasons.id |
| in_pot_game | boolean | NO | false | Whether player is in the pot game |
| in_kp_game | boolean | NO | false | Whether player is in the KP (Closest to Pin) game |
| has_paid | boolean | NO | false | Whether player has paid their entry fee |
| amount_paid | numeric | NO | 0 | Amount paid by player |
| created_at | timestamptz | NO | now() | Record creation timestamp |
| updated_at | timestamptz | NO | now() | Record update timestamp |

## Primary Key

Composite primary key on `(player_id, season_id)` - allows same player to have different pot game status per season.

## Relationships

- `player_id` references `players(id)` ON DELETE CASCADE
- `season_id` references `seasons(id)` ON DELETE CASCADE

## Indexes

- Primary key on `(player_id, season_id)`
- Index on `season_id` for efficient season-based queries

## Database Functions

### get_player_side_games

Returns all player side games records for a given season.

```sql
CREATE OR REPLACE FUNCTION get_player_side_games(p_season_id uuid DEFAULT NULL)
RETURNS TABLE (
  player_id uuid,
  season_id uuid,
  in_pot_game boolean,
  in_kp_game boolean,
  has_paid boolean,
  amount_paid numeric,
  created_at timestamptz,
  updated_at timestamptz
)
```

**Parameters:**
- `p_season_id` (optional): Season ID to filter by. If NULL, uses current active season.

**Returns:** Table of player side games records for the specified season.

### set_player_side_games

Upserts a player's side games record for a season.

```sql
CREATE OR REPLACE FUNCTION set_player_side_games(
  p_player_id uuid,
  p_season_id uuid,
  p_in_pot_game boolean DEFAULT NULL,
  p_in_kp_game boolean DEFAULT NULL,
  p_has_paid boolean DEFAULT NULL,
  p_amount_paid numeric DEFAULT NULL
)
RETURNS TABLE (
  player_id uuid,
  season_id uuid,
  in_pot_game boolean,
  in_kp_game boolean,
  has_paid boolean,
  amount_paid numeric,
  created_at timestamptz,
  updated_at timestamptz
)
```

**Parameters:**
- `p_player_id`: Player ID (required)
- `p_season_id`: Season ID (optional, defaults to current active season)
- `p_in_pot_game`: Whether player is in pot game (optional)
- `p_in_kp_game`: Whether player is in KP game (optional)
- `p_has_paid`: Whether player has paid (optional)
- `p_amount_paid`: Amount paid (optional)

**Returns:** The updated player side games record.

**Behavior:**
- If record exists for player+season, updates only the provided fields
- If record doesn't exist, creates new record with provided values (defaults to false/0 for unprovided fields)
- Uses ON CONFLICT to handle upsert logic

## Usage Examples

```sql
-- Get all pot game participants for current season
SELECT * FROM get_player_side_games(NULL);

-- Get pot game participants for specific season
SELECT * FROM get_player_side_games('season-uuid-here');

-- Add player to pot game for current season
SELECT * FROM set_player_side_games(
  'player-uuid',
  NULL,  -- current season
  true,  -- in_pot_game
  false, -- in_kp_game
  true,  -- has_paid
  20.00  -- amount_paid
);

-- Update only payment status for specific season
SELECT * FROM set_player_side_games(
  'player-uuid',
  'season-uuid',
  NULL,  -- don't change in_pot_game
  NULL,  -- don't change in_kp_game
  true,  -- has_paid
  20.00  -- amount_paid
);
```

## Migration History

- **2026-01-15**: Added `season_id` column and updated to composite primary key to support per-season pot game participation. Updated database functions to accept season parameter.
