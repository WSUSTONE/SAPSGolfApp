# SAPS Golf App Database Schema Overview

This document serves as the main index for the database schema documentation of the SAPS Golf App. The schema is split into functional parts for easier maintenance.

## Documentation Structure

- **[db-schema-overview.md](./db-schema-overview.md)** - This file - main index and relationships
- **[db-tables-core.md](./db-tables-core.md)** - Core tables (players, teams, seasons, matches, courses)
- **[db-tables-scoring.md](./db-tables-scoring.md)** - Scoring-related tables (scores, player_matches, statistics)
- **[db-tables-tournaments.md](./db-tables-tournaments.md)** - Tournament-related tables
- **[db-views.md](./db-views.md)** - All database views and materialized views
- **[db-functions.md](./db-functions.md)** - All stored procedures and functions
- **[db-triggers.md](./db-triggers.md)** - Database triggers

## Tables Overview

The database consists of the following main tables organized by functional area:

### Core Tables
- **admins** - Stores admin user references
- **players** - Player information and handicap data
- **seasons** - Season information and scheduling
- **teams** - Team information
- **team_players** - Player assignments to teams
- **courses** - Golf course information
- **course_data** - Hole-by-hole information for courses
- **tees** - Tee information for courses
- **drafts** - Draft sessions for season team creation
- **draft_picks** - Individual draft pick records

### Match and Scoring Tables
- **matches** - Match information and scheduling
- **player_matches** - Player-specific match data including scores
- **scores** - Individual hole scores for players in matches
- **player_statistics_base** - Player performance statistics (base table)
- **player_statistics** - Player performance statistics (view)
- **player_season_statistics** - Season-specific player statistics

### Tournament Tables
- **tournaments** - Tournament information
- **tournament_teams** - Teams participating in tournaments
- **tournament_players** - Players participating in tournaments
- **tournament_rounds** - Rounds within tournaments
- **players_match_scores** - Individual hole scores for players in matches (including tournament rounds)
- **tournament_scores** - Aggregated scores and standings for players in tournament rounds

## Key Relationships

### Player Hierarchy
```
players (1) → (M) team_players (M) → (1) teams
players (1) → (M) player_matches
players (1) → (M) scores
players (1) → (1) player_statistics_base
players (1) → (M) draft_picks
```

### Match Hierarchy
```
seasons (1) → (M) matches
matches (1) → (M) player_matches
player_matches (1) → (M) scores
courses (1) → (M) matches
tees (1) → (M) player_matches
```

### Draft Hierarchy
```
seasons (1) → (1) drafts
drafts (1) → (M) draft_picks
teams (1) → (M) draft_picks
players (1) → (M) draft_picks
```

### Tournament Hierarchy
```
tournaments (1) → (M) tournament_teams
tournaments (1) → (M) tournament_players
tournaments (1) → (M) tournament_rounds
tournament_rounds (1) → (M) tournament_scores
```

## Data Flow

### Match Completion Flow
1. Matches are created in `matches` table
2. Player assignments created in `player_matches` table
3. Individual hole scores recorded in `scores` table
4. Match completion triggers update to `player_statistics_base` via trigger
5. Leaderboards updated via views on `player_statistics_base`

### Statistics Flow
1. **Source**: Completed `player_matches` records (with gross_score and net_score)
2. **Trigger**: `update_player_statistics_from_match()` automatically processes completed matches
3. **Storage**: Aggregated data stored in `player_statistics_base` table
4. **Views**: `player_statistics` view provides read access to statistics
5. **Leaderboards**: Various leaderboard views use `player_statistics_base` as source

## Best Practices

1. **Always use purpose-built views instead of complex joins in application code:**
   - Use `player_matches_extended` when retrieving player match data
   - Use `match_details_view` when retrieving complete match information
   - Use `leaderboard_view` for player performance metrics and rankings

2. **Statistics Management:**
   - Statistics are automatically updated via triggers when matches are completed
   - Use `admin_backfill_player_statistics()` function to rebuild statistics if needed
   - Never manually modify `player_statistics_base` - use the trigger system

3. **Data Integrity:**
   - All foreign key relationships are enforced
   - Row Level Security (RLS) is enabled on most tables
   - Use RPC functions for data access when RLS blocks direct queries

## Migration Notes

- Migration files have been deprecated in favor of this documentation
- This documentation serves as the single source of truth for database schema
- Manual database changes should be reflected in these documentation files
