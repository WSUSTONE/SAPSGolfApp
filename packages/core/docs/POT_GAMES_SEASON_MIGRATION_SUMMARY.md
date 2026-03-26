# Pot Games Season Migration - Summary

## Overview
Pot games are now properly scoped to seasons. Previously, pot game participation was tracked globally per player, which caused issues since players can change between seasons.

## Changes Made

### 1. Database Schema Changes ✅
**File:** `packages/shared/docs/migrations/add_season_to_pot_games.sql`

- Added `season_id` column to `player_side_games` table
- Updated primary key to composite: `(player_id, season_id)`
- Added foreign key constraint to `seasons(id)`
- Migrated existing records to current active season
- Added index on `season_id` for performance

### 2. Database Functions Updated ✅

**`get_player_side_games(p_season_id uuid)`**
- Now accepts optional `season_id` parameter
- Defaults to current active season if not provided
- Returns only pot game records for specified season

**`set_player_side_games(...)`**
- Now accepts `season_id` parameter
- Defaults to current active season if not provided
- Uses composite key for upsert logic

### 3. TypeScript Types Updated ✅

**`PlayerSideGames` interface** (`packages/shared/src/types/playerSideGames.ts`)
```typescript
export interface PlayerSideGames {
  player_id: string;
  season_id: string;  // ← NEW
  in_pot_game: boolean;
  in_kp_game: boolean;
  has_paid: boolean;
  amount_paid: number;
  created_at: string;
  updated_at: string;
}
```

**`SetPlayerSideGamesInput` interface** (`packages/shared/src/services/playerSideGamesService.ts`)
```typescript
export interface SetPlayerSideGamesInput {
  playerId: string;
  seasonId?: string;  // ← NEW
  inPotGame?: boolean;
  inKpGame?: boolean;
  hasPaid?: boolean;
  amountPaid?: number;
}
```

### 4. Service Layer Updated ✅

**`PlayerSideGamesService`** (`packages/shared/src/services/playerSideGamesService.ts`)
- `getAllPlayerSideGames(seasonId?: string)` - now accepts season parameter
- `getPlayerSideGames(playerId, seasonId?: string)` - now accepts season parameter
- `setPlayerSideGames(input)` - now accepts seasonId in input

**`LeaderboardService`** (`packages/shared/src/services/leaderboardService.ts`)
- `getPlayerPotGameEntries(seasonId)` - now passes seasonId to PlayerSideGamesService

### 5. Documentation Created ✅

- `db-schema-player_side_games.md` - Complete schema documentation
- `migrations/add_season_to_pot_games.sql` - Migration script
- `migrations/run_migration.md` - Migration instructions
- `POT_GAMES_SEASON_MIGRATION_SUMMARY.md` - This file

## Current Status

✅ **Database migration completed**
✅ **TypeScript types updated**
✅ **Service layer updated**
✅ **Shared package builds successfully**
⏳ **UI already filters by season** (Leaderboard component passes selectedSeasonId)
⏳ **Historical data needs to be updated by user**

## What Works Now

1. **Season-Scoped Queries**: Pot game data is now properly filtered by season
2. **Multiple Seasons**: Same player can have different pot game status in different seasons
3. **Automatic Defaults**: If no season specified, uses current active season
4. **Backward Compatible**: Existing code continues to work (defaults to current season)

## Next Steps for User

### Update Historical Pot Game Data

You mentioned you'll go back and update historical data. Here's how:

**Option 1: Via Supabase Dashboard**
```sql
-- View current pot game data
SELECT 
  p.name as player_name,
  s.name as season_name,
  psg.*
FROM player_side_games psg
JOIN players p ON p.id = psg.player_id
JOIN seasons s ON s.id = psg.season_id
ORDER BY s.name, p.name;

-- Update pot game data for a specific player in a specific season
UPDATE player_side_games
SET 
  in_pot_game = true,
  in_kp_game = false,
  has_paid = true,
  amount_paid = 20.00
WHERE player_id = 'player-uuid-here'
  AND season_id = 'season-uuid-here';

-- Insert new pot game record for previous season
INSERT INTO player_side_games (player_id, season_id, in_pot_game, in_kp_game, has_paid, amount_paid)
VALUES ('player-uuid', 'previous-season-uuid', true, false, true, 20.00);
```

**Option 2: Via Admin UI** (if you build one)
- Create an admin page to manage pot game participation per season
- Allow bulk updates for historical seasons

## Testing Checklist

- [ ] Verify pot games show correct players for current season
- [ ] Switch to previous season and verify pot games update
- [ ] Add new player to pot game for current season
- [ ] Verify historical seasons show correct pot game data
- [ ] Test payment tracking per season

## Breaking Changes

**None** - The changes are backward compatible. Existing code that doesn't pass seasonId will automatically use the current active season.

## Files Modified

```
packages/shared/
├── docs/
│   ├── migrations/
│   │   ├── add_season_to_pot_games.sql (NEW)
│   │   └── run_migration.md (NEW)
│   ├── db-schema-player_side_games.md (NEW)
│   └── POT_GAMES_SEASON_MIGRATION_SUMMARY.md (NEW)
├── src/
│   ├── types/
│   │   └── playerSideGames.ts (MODIFIED - added season_id)
│   └── services/
│       ├── playerSideGamesService.ts (MODIFIED - added seasonId params)
│       └── leaderboardService.ts (MODIFIED - passes seasonId)
```

## Migration Date
January 15, 2026
