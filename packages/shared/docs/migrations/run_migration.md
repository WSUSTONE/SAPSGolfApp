# Running the Pot Games Season Migration

## Migration File
`add_season_to_pot_games.sql`

## How to Run

### Option 1: Supabase Dashboard (Recommended)
1. Go to your Supabase project dashboard
2. Navigate to **SQL Editor**
3. Click **New Query**
4. Copy and paste the contents of `add_season_to_pot_games.sql`
5. Click **Run** or press `Ctrl+Enter`

### Option 2: Using psql (if you have it installed)
```bash
psql "your-database-connection-string" -f add_season_to_pot_games.sql
```

### Option 3: Using Supabase CLI
```bash
supabase db execute --file add_season_to_pot_games.sql
```

## What This Migration Does

1. **Adds `season_id` column** to `player_side_games` table
2. **Migrates existing data** to the current active season
3. **Updates primary key** to composite `(player_id, season_id)`
4. **Adds foreign key constraint** to `seasons` table
5. **Updates database functions**:
   - `get_player_side_games(p_season_id)` - now accepts season parameter
   - `set_player_side_games(...)` - now requires season parameter

## After Running Migration

You'll need to:
1. Verify the migration succeeded
2. Update historical pot game data for previous seasons (if needed)
3. The code will be updated to pass `season_id` to all pot game queries

## Verification

After running, you can verify with:
```sql
-- Check table structure
\d player_side_games

-- Check current season
SELECT * FROM seasons WHERE is_current = true;

-- Check migrated data
SELECT * FROM player_side_games LIMIT 10;

-- Test the updated function
SELECT * FROM get_player_side_games(NULL);
```
