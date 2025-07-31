# SAPS Golf App Database Schema

This document serves as a reference for the database schema of the SAPS Golf App. It includes table definitions, relationships, and column details.

## Tables Overview

The database consists of the following main tables:

- **admins** - Stores admin user references
- **courses** - Golf course information
- **course_data** - Hole-by-hole information for courses
- **matches** - Match information and scheduling
- **player_matches** - Player-specific match data including scores
- **players** - Player information
- **scores** - Individual hole scores for players in matches
- **seasons** - Season information
- **teams** - Team information
- **team_players** - Player assignments to teams
- **player_statistics_base** - Player performance statistics aggregated from completed matches
- **player_statistics** - Player performance statistics view (season-by-season data)
- **player_season_statistics** - Season-specific player statistics and rankings
- **tees** - Tee information for courses
- **tournaments** - Tournament information
- **tournament_teams** - Teams participating in tournaments
- **tournament_players** - Players participating in tournaments
- **tournament_rounds** - Rounds within tournaments
- **players_match_scores** - Individual hole scores for players in matches (including tournament rounds)
- **tournament_scores** - Aggregated scores and standings for players in tournament rounds

## Detailed Schema

### scores

Stores individual hole scores for players in matches. Each row represents a single hole score for a player in a specific match.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | uuid_generate_v4() | Primary key |
| match_id | uuid | NO | | Foreign key to matches.id |
| player_id | uuid | NO | | Foreign key to players.id |
| opponent_id | uuid | YES | | Foreign key to players.id |
| course_id | uuid | NO | | Foreign key to courses.id |
| tee_id | uuid | NO | | Foreign key to tees.id |
| hole_number | integer | NO | | Hole number (1-18) |
| gross_score | integer | YES | | Gross score for the hole |
| round_type | text | NO | 'nine_hole' | Type of round (nine_hole, eighteen_hole, tournament_round) |
| nine_played | text | NO | 'front' | Which nine was played (front, back) |
| tournament_id | uuid | YES | | Foreign key to tournaments.id (for tournament rounds) |
| round_number | integer | YES | | Round number (for multi-round tournaments) |
| created_at | timestamptz | NO | NOW() | When the record was created |
| updated_at | timestamptz | NO | NOW() | When the record was last updated |

**Relationships:**
- `match_id` references `matches(id)`
- `player_id` references `players(id)`
- `opponent_id` references `players(id)`
- `course_id` references `courses(id)`
- `tee_id` references `tees(id)`
- `tournament_id` references `tournaments(id)`

**Indexes:**
- Primary key on `id`
- Index on `(match_id, player_id, hole_number)` for fast lookups
- Index on `player_id` for player statistics
- Index on `match_id` for match-related queries
- Automatically updated `updated_at` timestamp via trigger

### players_match_scores

Stores individual hole scores for players in matches, including tournament rounds. This table replaces the previous approach of storing all hole scores in a single row in the player_rounds table.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | uuid_generate_v4() | Primary key |
| player_id | uuid | NO | | Foreign key to players.id |
| match_id | uuid | NO | | Foreign key to matches.id |
| tournament_round_id | uuid | YES | | Foreign key to tournament_rounds.id (for tournament rounds) |
| hole_number | integer | NO | | Hole number (1-18) |
| gross_score | integer | YES | | Gross score for the hole |
| net_score | integer | YES | | Net score (gross - handicap) |
| points_earned | numeric(5,2) | YES | 0 | Points earned on this hole |
| created_at | timestamptz | NO | NOW() | When the record was created |
| updated_at | timestamptz | NO | NOW() | When the record was last updated |

**Relationships:**
- `player_id` references `players(id)`
- `match_id` references `matches(id)`
- `tournament_round_id` references `tournament_rounds(id)`

**Indexes:**
- Primary key on `id`
- Unique constraint on `(player_id, match_id, hole_number)`
- Indexes on `player_id`, `match_id`, and `tournament_round_id`

### tournament_scores

Stores aggregated scores and standings for players in tournament rounds.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | uuid_generate_v4() | Primary key |
| tournament_id | uuid | NO | | Foreign key to tournaments.id |
| player_id | uuid | NO | | Foreign key to players.id |
| tournament_round_id | uuid | NO | | Foreign key to tournament_rounds.id |
| total_gross_score | integer | YES | | Total gross score for the round |
| total_net_score | integer | YES | | Total net score for the round |
| total_points_earned | numeric(8,2) | YES | 0 | Total points earned in the round |
| position | integer | YES | | Player's position/ranking in the round |
| tiebreaker_info | text | YES | | Additional tiebreaker information |
| created_at | timestamptz | NO | NOW() | When the record was created |
| updated_at | timestamptz | NO | NOW() | When the record was last updated |

**Relationships:**
- `tournament_id` references `tournaments(id)`
- `player_id` references `players(id)`
- `tournament_round_id` references `tournament_rounds(id)`

**Indexes:**
- Primary key on `id`
- Unique constraint on `(tournament_id, player_id, tournament_round_id)`
- Indexes on `tournament_id`, `player_id`, and `tournament_round_id`

Note: The `player_rounds` table has been deprecated and removed. All scoring is now handled through the `scores` table, which stores individual hole scores for better flexibility and querying capabilities.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | uuid_generate_v4() | Primary key |
| match_id | uuid | NO | | Foreign key to matches.id |
| player_id | uuid | NO | | Foreign key to players.id |
| opponent_id | uuid | YES | | Foreign key to players.id |
| tee_id | uuid | YES | | Foreign key to tees.id |
| round_type | text | NO | | Type of round: 'nine_hole', 'eighteen_hole', or 'tournament_round' |
| nine_played | text | YES | | For 9-hole rounds: 'front' or 'back' |
| course_id | uuid | NO | | Foreign key to courses.id |
| status | text | NO | 'not_started' | Round status: 'not_started', 'in_progress', 'completed' |
| hole1_score - hole18_score | integer | YES | | Individual hole scores |
| front_nine_gross | integer | YES | | Sum of holes 1-9 |
| back_nine_gross | integer | YES | | Sum of holes 10-18 (for 18-hole rounds) |
| total_gross_score | integer | YES | | Total gross score for the round |
| total_net_score | integer | YES | | Total net score (gross - handicap) |
| points_earned | numeric(4,1) | YES | | Points earned in match play |
| round_result | text | YES | | Match result: 'win', 'loss', or 'tie' |
| tournament_id | uuid | YES | | For tournament rounds: foreign key to tournaments.id |
| round_number | integer | YES | | For multi-round tournaments |
| tournament_round_id | uuid | YES | | For tournament rounds: foreign key to tournament_rounds.id |
| created_at | timestamp with time zone | YES | now() | Record creation timestamp |
| updated_at | timestamp with time zone | YES | now() | Record update timestamp |
| completed_at | timestamp with time zone | YES | | When the round was completed |
| submitted_by | uuid | YES | | Foreign key to players.id - who submitted the score |

**Indexes:**
- Primary key on id
- Indexes on player_id, match_id, tournament_id
- Unique constraint on (player_id, match_id, round_type, nine_played, tournament_id, round_number)

**Relationships:**
- player_rounds.match_id → matches.id
- player_rounds.player_id → players.id
- player_rounds.opponent_id → players.id
- player_rounds.tee_id → tees.id
- player_rounds.course_id → courses.id
- player_rounds.tournament_id → tournaments.id
- player_rounds.submitted_by → players.id

**Triggers:**
- `update_player_round_calculations`: Automatically updates calculated fields (front_nine_gross, back_nine_gross, total_gross_score) when scores are updated

### scores

[LEGACY] Individual hole scores (deprecated in favor of player_rounds)

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| match_id | uuid | NO | | Foreign key to matches.id |
| player_id | uuid | NO | | Foreign key to players.id |
| opponent_id | uuid | NO | | Foreign key to players.id |
| hole_number | integer | NO | | Hole number (1-18) |
| gross_score | integer | NO | | Score for the hole |
| created_at | timestamp with time zone | YES | now() | Record creation timestamp |
| updated_at | timestamp with time zone | YES | now() | Record update timestamp |

## Score Management Functions

### set_player_score

Sets a single hole score for a player, creating the round record if it does not exist.

**Parameters:**
- `p_match_id` (uuid): Match ID
- `p_player_id` (uuid): Player ID
- `p_opponent_id` (uuid): Opponent's player ID
- `p_course_id` (uuid): Course ID
- `p_tee_id` (uuid): Tee ID
- `p_hole_number` (integer): Hole number (1-18)
- `p_score` (integer): Score for the hole
- `p_round_type` (text): 'nine_hole', 'eighteen_hole', or 'tournament_round' (default: 'nine_hole')
- `p_nine_played` (text): For 9-hole rounds: 'front' or 'back' (default: 'front')
- `p_tournament_id` (uuid, optional): For tournament rounds
- `p_round_number` (integer, optional): For multi-round tournaments

**Returns:** JSONB with success status and the updated round data

### get_player_round

Retrieves the round data for a specific player in a match.

**Parameters:**
- `p_match_id` (uuid): Match ID
- `p_player_id` (uuid): Player ID
- `p_round_type` (text): 'nine_hole', 'eighteen_hole', or 'tournament_round' (default: 'nine_hole')
- `p_nine_played` (text): For 9-hole rounds: 'front' or 'back' (default: 'front')
- `p_tournament_id` (uuid, optional): For tournament rounds
- `p_round_number` (integer, optional): For multi-round tournaments

**Returns:** JSONB with success status and the round data

### get_match_scores

Retrieves all player rounds for a specific match.

**Parameters:**
- `p_match_id` (uuid): Match ID
- `p_round_type` (text): 'nine_hole', 'eighteen_hole', or 'tournament_round' (default: 'nine_hole')
- `p_tournament_id` (uuid, optional): For tournament rounds
- `p_round_number` (integer, optional): For multi-round tournaments

**Returns:** JSONB with success status and an array of round data

## Detailed Schema

### admins

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| player_id | uuid | NO | | Foreign key to players.id |
| created_at | timestamp with time zone | YES | timezone('utc'::text, now()) | Record creation timestamp |

### courses

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | uuid_generate_v4() | Primary key |
| name | text | NO | | Course name |
| city | text | YES | | City location |
| state | text | YES | | State/province |
| country | text | YES | | Country |
| created_at | timestamp with time zone | YES | now() | Record creation timestamp |
| updated_at | timestamp with time zone | YES | now() | Record update timestamp |

#### `tees`

Stores information about different sets of tees on a golf course. Each tee set has its own slope and rating.

| Column Name  | Data Type                | Nullable | Default             | Description                                      |
|--------------|--------------------------|----------|---------------------|--------------------------------------------------|
| id           | uuid                     | NO       | uuid_generate_v4()  | Primary key, unique identifier for the tee.      |
| name         | text                     | NO       |                     | Name of the tee set (e.g., "Championship", "Men's", "Ladies"). |
| color        | text                     | NO       |                     | Color associated with the tee set (e.g., "Blue", "White", "Red"). |
| slope        | integer                  | NO       |                     | Slope rating for this set of tees.               |
| rating       | numeric                  | NO       |                     | Course rating for this set of tees.              |
| created_at   | timestamp with time zone | YES      | now()               | Timestamp of when the record was created.        |
| updated_at   | timestamp with time zone | YES      | now()               | Timestamp of when the record was last updated.   |
| course_id    | uuid                     | YES      |                     | Foreign key referencing the `courses(id)` table, linking the tee to a specific course. |

Relationships:
- Belongs to `courses` (via `course_id`).
- Referenced by `player_matches` (via `tee_id`).
- Referenced by `holes` (via `tee_id`).

---

### course_data

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | uuid_generate_v4() | Primary key |
| course | text | NO | | Course name reference |
| hole_number | integer | NO | | Hole number (1-18) |
| par | integer | NO | | Par value for hole |
| yardage | integer | NO | | Yardage for hole |
| stroke_index | integer | NO | | Stroke index/handicap |
| created_at | timestamp with time zone | YES | now() | Record creation timestamp |
| updated_at | timestamp with time zone | YES | now() | Record update timestamp |
| course_id | uuid | NO | | Foreign key to courses.id |
| tee_id | uuid | YES | | Foreign key to tees.id |

### matches

Stores information about golf matches between teams, including scheduling and results.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | uuid_generate_v4() | Primary key |
| date | date | NO | | Match date |
| season_id | uuid | NO | | Foreign key to seasons.id |
| home_team_id | uuid | NO | | Foreign key to teams.id |
| away_team_id | uuid | NO | | Foreign key to teams.id |
| course | text | NO | | Course name (legacy field, prefer using course_id) |
| status | text | NO | 'scheduled'::text | Match status (scheduled/in_progress/completed/upcoming) |
| week_number | integer | NO | | Week number in season |
| created_at | timestamp with time zone | YES | now() | Record creation timestamp |
| updated_at | timestamp with time zone | YES | now() | Record update timestamp |
| home_team_score | numeric | YES | 0 | Home team's total points |
| away_team_score | numeric | YES | 0 | Away team's total points |
| course_id | uuid | NO | | Foreign key to courses.id |

**Relationships:**
- Belongs to `seasons` (via `season_id`)
- Belongs to `teams` (via `home_team_id` and `away_team_id`)
- Belongs to `courses` (via `course_id`)
- Has many `player_matches`
- Has many `scores`

**Important Notes:**
- The `course` field is maintained for backward compatibility but `course_id` should be used for new development
- Status values should be one of: 'scheduled', 'in_progress', 'completed', 'upcoming'

### player_matches

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | uuid_generate_v4() | Primary key |
| match_id | uuid | NO | | Foreign key to matches.id |
| player_id | uuid | NO | | Foreign key to players.id |
| opponent_id | uuid | NO | | Foreign key to players.id |
| points | numeric | NO | 0 | Points earned in match |
| gross_score | integer | YES | | Gross score for 9 holes |
| net_score | integer | YES | | Net score for 9 holes |
| created_at | timestamp with time zone | YES | now() | Record creation timestamp |
| updated_at | timestamp with time zone | YES | now() | Record update timestamp |
| player_handicap | integer | YES | | Player's handicap for this match |
| opponent_handicap | integer | YES | | Opponent's handicap for this match |
| opponent_gross_score | integer | YES | | Opponent's gross score |
| opponent_net_score | integer | YES | | Opponent's net score |
| opponent_points | numeric | YES | | Opponent's points |
| tee_id | uuid | YES | | Foreign key to tees.id |
| position | integer | YES | | Player's position within team |
| nine_played | text | NO | | Which nine holes played (front/back) |
| status | text | YES | | Match status (scheduled/in_progress/upcoming/completed) |
| tee_time | text | YES | | Scheduled tee time |

**Relationships:**
- Belongs to `matches` (via `match_id`)
- Belongs to `players` (via `player_id` and `opponent_id`)
- Belongs to `tees` (via `tee_id`)
- Has many `scores`

### player_matches_extended

A comprehensive view joining player_matches with related tables for complete match information.

| Column | Type | Nullable | Description |
|--------|------|----------|-------------|
| id | uuid | NO | Primary key from player_matches |
| match_id | uuid | NO | Reference to matches.id |
| player_id | uuid | NO | Reference to players.id |
| opponent_id | uuid | NO | Reference to players.id for opponent |
| tee_time | text | YES | Scheduled tee time |
| tee_id | uuid | YES | Reference to tees.id |
| position | integer | YES | Player position (1-6) |
| nine_played | text | NO | Front or back nine designation |
| gross_score | integer | YES | Gross score for the player |
| net_score | integer | YES | Net score for the player |
| points | numeric | NO | Points earned by the player |
| opponent_gross_score | integer | YES | Opponent's gross score |
| opponent_net_score | integer | YES | Opponent's net score |
| opponent_points | numeric | YES | Points earned by opponent |
| created_at | timestamp with time zone | YES | Record creation timestamp |
| updated_at | timestamp with time zone | YES | Record update timestamp |
| date | date | NO | Match date |
| week_number | integer | NO | Week number within season |
| status | text | NO | Match status (scheduled/in_progress/upcoming/completed) |
| course_id | uuid | NO | Reference to courses.id |
| course_name | text | NO | Name of the course |
| player_name | text | NO | Name of the player |
| player_handicap | numeric | NO | Player's handicap index |
| opponent_name | text | YES | Name of the opponent player |
| opponent_handicap | numeric | YES | Opponent's handicap index |
| team_id | uuid | YES | Player's team ID |
| team_name | text | YES | Player's team name |
| opponent_team_id | uuid | YES | Opponent's team ID |
| opponent_team_name | text | YES | Opponent's team name |
| opponent_actual_team_id | uuid | YES | ID of the opposing team |
| opponent_actual_team_name | text | YES | Name of the opposing team |

**SQL Definition:**
```sql
SELECT pm.id,
  pm.match_id,
  pm.player_id,
  pm.opponent_id,
  pm.tee_time,
  pm.tee_id,
  pm."position",
  pm.nine_played,
  pm.gross_score,
  pm.net_score,
  pm.points,
  pm.opponent_gross_score,
  pm.opponent_net_score,
  pm.opponent_points,
  pm.created_at,
  pm.updated_at,
  m.date,
  m.week_number,
  m.status,
  m.course_id,
  c.name AS course_name,
  p.name AS player_name,
  p.index AS player_handicap,
  o.name AS opponent_name,
  o.index AS opponent_handicap,
  pt.team_id,
  pt.team_name,
  ot.team_id AS opponent_team_id,
  ot.team_name AS opponent_team_name,
  CASE
      WHEN m.home_team_id = pt.team_id THEN m.away_team_id
      ELSE m.home_team_id
  END AS opponent_actual_team_id,
  CASE
      WHEN m.home_team_id = pt.team_id THEN away_teams.name
      ELSE home_teams.name
  END AS opponent_actual_team_name
FROM player_matches pm
  JOIN matches m ON pm.match_id = m.id
  JOIN players p ON pm.player_id = p.id
  LEFT JOIN players o ON pm.opponent_id = o.id
  JOIN courses c ON m.course_id = c.id
  LEFT JOIN teams home_teams ON m.home_team_id = home_teams.id
  LEFT JOIN teams away_teams ON m.away_team_id = away_teams.id
  LEFT JOIN LATERAL ( SELECT tp.team_id,
      t.name AS team_name
      FROM team_players tp
      JOIN teams t ON tp.team_id = t.id
      WHERE tp.player_id = p.id AND (tp.team_id = m.home_team_id OR tp.team_id = m.away_team_id)
      LIMIT 1) pt ON true
  LEFT JOIN LATERAL ( SELECT tp.team_id,
      t.name AS team_name
      FROM team_players tp
      JOIN teams t ON tp.team_id = t.id
      WHERE tp.player_id = o.id AND (tp.team_id = m.home_team_id OR tp.team_id = m.away_team_id)
      LIMIT 1) ot ON true;
```

**Usage:**
- Primary view for retrieving detailed player match information
- Used in dashboard, match details, and scorecards
- Includes all related entities needed for UI rendering

### upcoming_matches

A view that provides data for upcoming (upcoming or in-progress) matches.

| Column | Type | Nullable | Description |
|--------|------|----------|-------------|
| id | uuid | YES | Primary key from player_matches |
| match_id | uuid | YES | Foreign key to matches.id |
| player_id | uuid | YES | Foreign key to players.id |
| opponent_id | uuid | YES | Foreign key to players.id |
| points | numeric | YES | Points earned in match |
| gross_score | integer | YES | Player's gross score |
| net_score | integer | YES | Player's net score |
| created_at | timestamp with time zone | YES | Record creation timestamp |
| updated_at | timestamp with time zone | YES | Record update timestamp |
| nine_played | text | YES | Which nine holes played (front/back) |
| opponent_gross_score | integer | YES | Opponent's gross score |
| opponent_net_score | integer | YES | Opponent's net score |
| opponent_points | numeric | YES | Opponent's points |
| tee_id | uuid | YES | Foreign key to tees.id |
| position | integer | YES | Player's position within team |
| tee_time | text | YES | Scheduled tee time |
| player_hcp | integer | YES | Player's handicap for this match |
| opponent_hcp | integer | YES | Opponent's handicap for this match |

**Usage:**
- Used for displaying upcoming matches on the Matches page
- Filters out completed matches and only includes upcoming or in-progress matches

### player_statistics

A view that aggregates player performance statistics.

| Column | Type | Nullable | Description |
|--------|------|----------|-------------|
| id | uuid | YES | Primary key |
| player_id | uuid | YES | Foreign key to players.id |
| player_name | text | YES | Player's full name |
| matches_played | integer | YES | Number of matches played |
| total_points | numeric | YES | Total points earned across all matches |
| average_points | numeric | YES | Average points per match |
| average_gross_score | numeric | YES | Average gross score per match |
| average_net_score | numeric | YES | Average net score per match |
| position | integer | YES | Player's position/rank in statistics |
| created_at | timestamp with time zone | YES | Record creation timestamp |
| updated_at | timestamp with time zone | YES | Record update timestamp |

**Usage:**
- Used for displaying player statistics and leaderboards
- Provides aggregated performance metrics for each player

### team_leaderboard_view

A view that provides team standings and performance metrics.

| Column | Type | Nullable | Description |
|--------|------|----------|-------------|
| season_id | uuid | YES | Foreign key to seasons.id |
| team_id | uuid | YES | Foreign key to teams.id |
| team_name | text | YES | Name of the team |
| total_points | numeric | YES | Total points earned by the team |
| matches_won | bigint | YES | Number of matches won by the team |
| matches_played | bigint | YES | Number of matches played by the team |
| rank | bigint | YES | Team's rank in the leaderboard |

**Usage:**
- Used for displaying team leaderboards and standings
- Provides aggregated team performance metrics

### team_standings

A view that provides season-specific team standings information.

| Column | Type | Nullable | Description |
|--------|------|----------|-------------|
| season_id | uuid | YES | Foreign key to seasons.id |
| season_name | text | YES | Name of the season |
| team_id | uuid | YES | Foreign key to teams.id |
| team_name | text | YES | Name of the team |
| matches_played | bigint | YES | Number of matches played |
| total_points | numeric | YES | Total points earned by the team |
| rank | bigint | YES | Team's rank in the standings |

**Usage:**
- Used for displaying team standings within a specific season
- Similar to team_leaderboard_view but includes season information

### teams_with_players_view

A view that joins teams with their assigned players.

| Column | Type | Nullable | Description |
|--------|------|----------|-------------|
| team_id | uuid | YES | Foreign key to teams.id |
| team_name | text | YES | Name of the team |
| player_id | uuid | YES | Foreign key to players.id |
| player_name | text | YES | Name of the player |
| player_index | numeric | YES | Player's handicap index |
| position | integer | YES | Player's position within the team |
| team_player_id | uuid | YES | Primary key from team_players |

**Usage:**
- Used for displaying team rosters with player information
- Simplifies queries that need both team and player data

### upcoming_matches

A view that provides data for upcoming (upcoming or in-progress) matches.

| Column | Type | Nullable | Description |
|--------|------|----------|-------------|
| id | uuid | YES | Primary key from player_matches |
| match_id | uuid | YES | Foreign key to matches.id |
| player_id | uuid | YES | Foreign key to players.id |
| opponent_id | uuid | YES | Foreign key to players.id |
| points | numeric | YES | Points earned in match |
| gross_score | integer | YES | Player's gross score |
| net_score | integer | YES | Player's net score |
| created_at | timestamp with time zone | YES | Record creation timestamp |
| updated_at | timestamp with time zone | YES | Record update timestamp |
| nine_played | text | YES | Which nine holes played (front/back) |
| opponent_gross_score | integer | YES | Opponent's gross score |
| opponent_net_score | integer | YES | Opponent's net score |
| opponent_points | numeric | YES | Opponent's points |
| tee_id | uuid | YES | Foreign key to tees.id |
| position | integer | YES | Player's position within team |
| tee_time | text | YES | Scheduled tee time |
| player_hcp | integer | YES | Player's handicap for this match |
| opponent_hcp | integer | YES | Opponent's handicap for this match |

**Usage:**
- Used for displaying upcoming matches on the Matches page
- Filters out completed matches and only includes upcoming or in-progress matches

### player_statistics

A view that aggregates player performance statistics.

| Column | Type | Nullable | Description |
|--------|------|----------|-------------|
| id | uuid | YES | Primary key |
| player_id | uuid | YES | Foreign key to players.id |
| player_name | text | YES | Player's full name |
| matches_played | integer | YES | Number of matches played |
| total_points | numeric | YES | Total points earned across all matches |
| average_points | numeric | YES | Average points per match |
| average_gross_score | numeric | YES | Average gross score per match |
| average_net_score | numeric | YES | Average net score per match |
| position | integer | YES | Player's position/rank in statistics |
| created_at | timestamp with time zone | YES | Record creation timestamp |
| updated_at | timestamp with time zone | YES | Record update timestamp |

**Usage:**
- Used for displaying player statistics and leaderboards
- Provides aggregated performance metrics for each player

### team_leaderboard_view

A view that provides team standings and performance metrics.

| Column | Type | Nullable | Description |
|--------|------|----------|-------------|
| season_id | uuid | YES | Foreign key to seasons.id |
| team_id | uuid | YES | Foreign key to teams.id |
| team_name | text | YES | Name of the team |
| total_points | numeric | YES | Total points earned by the team |
| matches_won | bigint | YES | Number of matches won by the team |
| matches_played | bigint | YES | Number of matches played by the team |
| rank | bigint | YES | Team's rank in the leaderboard |

**Usage:**
- Used for displaying team leaderboards and standings
- Provides aggregated team performance metrics

### team_standings

A view that provides season-specific team standings information.

| Column | Type | Nullable | Description |
|--------|------|----------|-------------|
| season_id | uuid | YES | Foreign key to seasons.id |
| season_name | text | YES | Name of the season |
| team_id | uuid | YES | Foreign key to teams.id |
| team_name | text | YES | Name of the team |
| matches_played | bigint | YES | Number of matches played |
| total_points | numeric | YES | Total points earned by the team |
| rank | bigint | YES | Team's rank in the standings |

**Usage:**
- Used for displaying team standings within a specific season
- Similar to team_leaderboard_view but includes season information

### teams_with_players_view

A view that joins teams with their assigned players.

| Column | Type | Nullable | Description |
|--------|------|----------|-------------|
| team_id | uuid | YES | Foreign key to teams.id |
| team_name | text | YES | Name of the team |
| player_id | uuid | YES | Foreign key to players.id |
| player_name | text | YES | Name of the player |
| player_index | numeric | YES | Player's handicap index |
| position | integer | YES | Player's position within the team |
| team_player_id | uuid | YES | Primary key from team_players |

**Usage:**
- Used for displaying team rosters with player information
- Simplifies queries that need both team and player data

## Database Functions and RPCs

The following functions and RPC calls are available in the database for optimized data access:

### debug_get_player_matches_by_id

A debug function to directly fetch player matches by player ID without using views.

```sql
CREATE OR REPLACE FUNCTION debug_get_player_matches_by_id(p_player_id uuid)
RETURNS SETOF player_matches
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT * FROM player_matches
  WHERE player_id = p_player_id;
END;
$$;
```

**Usage:**
- Debug function for directly querying the player_matches table
- Bypasses views to help diagnose data retrieval issues

### create_team_match

Creates a new team match with proper RLS permissions.

```sql
CREATE OR REPLACE FUNCTION public.create_team_match(
    p_home_team_id uuid,
    p_away_team_id uuid,
    p_date text,
    p_course_id uuid,
    p_course text,
    p_week_number integer,
    p_season_id uuid,
    p_status text
)
RETURNS public.matches
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_new_match jsonb;
BEGIN
  INSERT INTO public.matches (
    home_team_id, away_team_id, date, course_id, course,
    week_number, season_id, status
  )
  VALUES (
    p_home_team_id, p_away_team_id, p_date::date, p_course_id, p_course,
    p_week_number, p_season_id, p_status
  )
  RETURNING to_jsonb(matches.*) INTO v_new_match;
  
  RETURN v_new_match;
END;
$$;
```

**Parameters:**
- `p_home_team_id` (uuid): ID of the home team
- `p_away_team_id` (uuid): ID of the away team
- `p_date` (text): Match date in YYYY-MM-DD format (automatically cast to date type)
- `p_course_id` (uuid): ID of the course where the match is played
- `p_course` (text): Name of the course
- `p_week_number` (integer): Week number in the season
- `p_season_id` (uuid): ID of the season
- `p_status` (text): Match status (e.g., 'scheduled')

**Returns:** The newly created match record

**Notes:**
- This function uses SECURITY DEFINER to bypass RLS policies
- Allows creating matches without RLS permission errors


### get_player_matches_by_status

Returns player matches filtered by match status.

```sql
CREATE OR REPLACE FUNCTION get_player_matches_by_status(p_player_id uuid)
RETURNS SETOF player_matches_extended
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT * FROM player_matches_extended
  WHERE player_id = p_player_id
  ORDER BY date DESC;
END;
$$;
```

**Usage:**
- Used by MatchesService to fetch player match data
- Returns data from player_matches_extended view with proper sorting

### get_course_holes

Retrieves hole information for a specific course and tee.

```sql
CREATE OR REPLACE FUNCTION get_course_holes(p_course_id uuid, p_tee_id uuid)
RETURNS TABLE (
  hole_number integer,
  par integer,
  yardage integer,
  stroke_index integer
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    cd.hole_number,
    cd.par,
    cd.yardage,
    cd.stroke_index
  FROM 
    course_data cd
  WHERE 
    cd.course_id = p_course_id AND
    cd.tee_id = p_tee_id
  ORDER BY
    cd.hole_number;
END;
$$;
```

**Usage:**
- Used by MatchesService to retrieve course hole information
- Provides hole details needed for score entry and match play

#### `scores`

Stores the gross score for each player on each hole within a match.

| Column Name  | Data Type                | Nullable | Default             | Description                                      |
|--------------|--------------------------|----------|---------------------|--------------------------------------------------|
| id           | uuid                     | NO       | uuid_generate_v4()  | Primary key, unique identifier for the score entry. |
| match_id     | uuid                     | NO       |                     | Foreign key referencing `matches(id)`.           |
| player_id    | uuid                     | NO       |                     | Foreign key referencing `players(id)` for the player who made the score. |
| opponent_id  | uuid                     | NO       |                     | Foreign key referencing `players(id)` for the opponent in that specific hole pairing. |
| hole_number  | integer                  | NO       |                     | The number of the hole (1-18).                   |
| gross_score  | integer                  | NO       |                     | The player's gross score on this hole.           |
| created_at   | timestamp with time zone | YES      | now()               | Timestamp of when the record was created.        |
| updated_at   | timestamp with time zone | YES      | now()               | Timestamp of when the record was last updated.   |

Relationships:
- Belongs to `matches` (via `match_id`).
- Belongs to `players` (via `player_id`).
- Belongs to `players` (via `opponent_id`).

---

### player_season_statistics    

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| player_id | uuid | NO | | Foreign key to players.id |
| season_id | uuid | NO | | Foreign key to seasons.id |
| team_id | uuid | NO | | Foreign key to teams.id |
| player_name | text | NO | | Player name |
| team_name | text | NO | | Team name |
| matches_played | integer | YES | 0 | Number of matches played |
| matches_won | integer | YES | 0 | Number of matches won |
| total_points | numeric | YES | 0 | Total points earned |
| average_points | numeric | YES | 0 | Average points per match |
| average_gross_score | numeric | YES | 0 | Average gross score |
| average_net_score | numeric | YES | 0 | Average net score |
| low_gross_score | numeric | YES | 0 | Lowest gross score |
| low_net_score | numeric | YES | 0 | Lowest net score |
| final_rank | integer | YES | 0 | Final ranking position |
| created_at | timestamp with time zone | YES | now() | Record creation timestamp |

### player_statistics_base

Base table that stores aggregated player performance statistics. This table is populated from completed matches in the `player_matches` table using data from the `player_matches_extended` view.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| player_id | uuid | NO | | Foreign key to players.id |
| player_name | text | NO | | Player name |
| matches_played | integer | YES | 0 | Number of matches played |
| total_points | numeric | YES | 0 | Total points earned |
| average_points | numeric | YES | 0 | Average points per match |
| average_gross_score | numeric | YES | 0 | Average gross score |
| average_net_score | numeric | YES | 0 | Average net score |
| position | integer | YES | 0 | Current leaderboard position |
| created_at | timestamp with time zone | YES | now() | Record creation timestamp |
| updated_at | timestamp with time zone | YES | now() | Record update timestamp |

### player_statistics

View that provides season-by-season player statistics data. This view aggregates data from `player_statistics_base` to show historical performance across multiple seasons.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | YES | | Primary key from base table |
| player_id | uuid | YES | | Foreign key to players.id |
| player_name | text | YES | | Player name |
| matches_played | integer | YES | | Number of matches played |
| total_points | numeric | YES | | Total points earned |
| average_points | numeric | YES | | Average points per match |
| average_gross_score | numeric | YES | | Average gross score |
| average_net_score | numeric | YES | | Average net score |
| position | integer | YES | | Leaderboard position |
| created_at | timestamp with time zone | YES | | Record creation timestamp |
| updated_at | timestamp with time zone | YES | | Record update timestamp |

### player_season_statistics

Table that stores comprehensive season-specific player statistics and rankings. This is the primary table used for leaderboard functionality.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| player_id | uuid | NO | | Foreign key to players.id |
| season_id | uuid | NO | | Foreign key to seasons.id |
| team_id | uuid | NO | | Foreign key to teams.id |
| player_name | text | NO | | Player name |
| team_name | text | NO | | Team name |
| matches_played | integer | YES | 0 | Number of matches played |
| matches_won | integer | YES | 0 | Number of matches won |
| total_points | numeric | YES | 0 | Total points earned |
| average_points | numeric | YES | 0 | Average points per match |
| average_gross_score | numeric | YES | 0 | Average gross score |
| average_net_score | numeric | YES | 0 | Average net score |
| low_gross_score | numeric | YES | 0 | Lowest gross score |
| low_net_score | numeric | YES | 0 | Lowest net score |
| final_rank | integer | YES | 0 | Final season ranking position |
| created_at | timestamp with time zone | YES | now() | Record creation timestamp |
| average_gross_score | numeric | YES | 0 | Average gross score |
| average_net_score | numeric | YES | 0 | Average net score |
| position | integer | YES | 0 | Player position/ranking |
| created_at | timestamp with time zone | YES | now() | Record creation timestamp |
| updated_at | timestamp with time zone | YES | now() | Record update timestamp |

**Relationships:**
- Belongs to `players` (via `player_id`)

**Usage:**
- Updated automatically from completed matches via backend pipeline
- Source data for player leaderboards and statistics
- Used by `player_statistics` view for read operations

### player_statistics

View that provides read access to player performance statistics from the `player_statistics_base` table.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | YES | | Primary key from base table |
| player_id | uuid | YES | | Foreign key to players.id |
| player_name | text | YES | | Player name |
| matches_played | integer | YES | | Number of matches played |
| total_points | numeric | YES | | Total points earned |
| average_points | numeric | YES | | Average points per match |
| average_gross_score | numeric | YES | | Average gross score |
| average_net_score | numeric | YES | | Average net score |
| position | integer | YES | | Player position/ranking |
| created_at | timestamp with time zone | YES | | Record creation timestamp |
| updated_at | timestamp with time zone | YES | | Record update timestamp |

**Usage:**
- Used by frontend applications for displaying player leaderboards
- Ordered by `total_points` (descending) for rankings
- Read-only view of player statistics data

### players

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | uuid_generate_v4() | Primary key |
| name | text | NO | | Player's full name |
| email | text | NO | | Email address (used for auth) |
| phone | text | YES | | Contact phone number |
| index | numeric | NO | | Player's handicap index |
| date_of_birth | date | YES | | Date of birth |
| years_active | integer | YES | | Years active in SAPS |
| created_at | timestamp with time zone | YES | now() | Record creation timestamp |
| updated_at | timestamp with time zone | YES | now() | Record update timestamp |

### scores

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | uuid_generate_v4() | Primary key |
| match_id | uuid | NO | | Foreign key to matches.id |
| player_id | uuid | NO | | Foreign key to players.id |
| opponent_id | uuid | NO | | Foreign key to players.id |
| hole_number | integer | NO | | Hole number (1-9) |
| gross_score | integer | NO | | Gross score for the hole |
| created_at | timestamp with time zone | YES | now() | Record creation timestamp |
| updated_at | timestamp with time zone | YES | now() | Record update timestamp |

### seasons

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | uuid_generate_v4() | Primary key |
| name | text | NO | | Season name/year |
| start_date | date | NO | | Season start date |
| end_date | date | NO | | Season end date |
| is_active | boolean | YES | false | Whether season is active |
| created_at | timestamp with time zone | YES | now() | Record creation timestamp |


### tournament_teams

| Column        | Type                      | Nullable | Default           | Description                               |
|---------------|---------------------------|----------|-------------------|-------------------------------------------|
| id            | uuid                      | NO       | gen_random_uuid() | Primary key                               |
| tournament_id | uuid                      | NO       |                   | Foreign key to tournaments.id             |
| team_id       | uuid                      | NO       |                   | Foreign key to teams.id                   |
| name          | text                      | NO       |                   | Team name for the tournament              |
| position      | integer                   | YES      |                   | Seed or rank in the tournament            |
| total_score   | numeric                   | YES      | 0                 | Total score for the team in the tournament|
| created_at    | timestamp with time zone  | YES      | now()             | Record creation timestamp                 |
| updated_at    | timestamp with time zone  | YES      | now()             | Record update timestamp                   |

### tournament_players

| Column        | Type                      | Nullable | Default           | Description                               |
|---------------|---------------------------|----------|-------------------|-------------------------------------------|
| id            | uuid                      | NO       | gen_random_uuid() | Primary key                               |
| tournament_id | uuid                      | NO       |                   | Foreign key to tournaments.id             |
| team_id       | uuid                      | NO       |                   | Foreign key to teams.id                   |
| player_id     | uuid                      | NO       |                   | Foreign key to players.id                 |
| handicap      | integer                   | YES      |                   | Player's handicap for the tournament      |
| position      | integer                   | YES      |                   | Player's position on the team             |
| total_score   | numeric                   | YES      | 0                 | Player's total score in the tournament    |
| created_at    | timestamp with time zone  | YES      | now()             | Record creation timestamp                 |
| updated_at    | timestamp with time zone  | YES      | now()             | Record update timestamp                   |

### team_players

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | uuid_generate_v4() | Primary key |
| team_id | uuid | NO |  | Foreign key to teams.id |
| player_id | uuid | NO |  | Foreign key to players.id |
| position | integer | NO |  | Player's position within team |
| created_at | timestamp with time zone | YES | now() | Record creation timestamp |
| updated_at | timestamp with time zone | YES | now() | Record update timestamp |

## Database Views

The following views have been created to simplify data access:

### match_details_view

Combines player, team, and match data in a single query.

**SQL Definition:**
```sql
SELECT m.id AS match_id,
  m.date,
  m.status,
  m.week_number,
  m.home_team_id,
  ht.name AS home_team_name,
  m.away_team_id,
  at.name AS away_team_name,
  m.course_id,
  c.name AS course_name,
  m.home_team_score,
  m.away_team_score,
  s.name AS season_name,
  s.id AS season_id
FROM matches m
  JOIN teams ht ON m.home_team_id = ht.id
  JOIN teams at ON m.away_team_id = at.id
  JOIN courses c ON m.course_id = c.id
  JOIN seasons s ON m.season_id = s.id;
```

**Usage:**
- Used for displaying match details in the UI
- Provides essential match information with related team and course data

### player_matches_extended

Pre-joins player, team, and match data to provide a comprehensive view of player matches with all related information.

#### Schema

| Column | Type | Nullable | Description |
|--------|------|----------|-------------|
| id | uuid | NO | Player match ID (from player_matches) |
| match_id | uuid | NO | Reference to matches.id |
| player_id | uuid | NO | Player's ID |
| opponent_id | uuid | YES | Opponent's player ID |
| tee_time | text | YES | Scheduled tee time |
| tee_id | uuid | YES | Reference to tees.id |
| position | integer | NO | Player's position in the match |
| nine_played | text | NO | NinePlayed enum value (front/back) |
| gross_score | numeric | YES | Player's gross score |
| net_score | numeric | YES | Player's net score |
| points | numeric | YES | Points earned |
| opponent_gross_score | numeric | YES | Opponent's gross score |
| opponent_net_score | numeric | YES | Opponent's net score |
| opponent_points | numeric | YES | Opponent's points |
| created_at | timestamp | YES | Record creation timestamp |
| updated_at | timestamp | YES | Record update timestamp |
| date | date | YES | Match date |
| week_number | integer | YES | Week number of the match |
| status | text | YES | Match status |
| course_id | uuid | YES | Reference to courses.id |
| course_name | text | YES | Course name |

| player_name | text | YES | Player's full name |
| player_handicap | numeric | YES | Player's handicap index |
| opponent_name | text | YES | Opponent's full name |
| opponent_handicap | numeric | YES | Opponent's handicap index |
| team_id | uuid | YES | Player's team ID |
| team_name | text | YES | Player's team name |
| opponent_team_id | uuid | YES | Opponent's team ID |
| opponent_team_name | text | YES | Opponent's team name |
| opponent_actual_team_id | uuid | YES | Opponent's actual team ID |
| opponent_actual_team_name | text | YES | Opponent's actual team name |

#### Description
This view combines data from multiple tables to provide a complete picture of player matches, including:
- Player and opponent details
- Team information for both players
- Match scheduling and status
- Scoring information
- Course and season details

The view is designed to simplify queries that need to display or analyze match data by pre-joining the relevant tables.

### leaderboard_view (Materialized)

Materialized view that combines player statistics with team info.

**SQL Definition:**
```sql
CREATE MATERIALIZED VIEW leaderboard_view AS
SELECT p.id AS player_id,
  p.name AS player_name,
  p.index AS player_handicap,
  t.id AS team_id,
  t.name AS team_name,
  COUNT(DISTINCT pm.match_id) AS matches_played,
  COALESCE(SUM(pm.points), 0) AS total_points,
  CASE
    WHEN COUNT(pm.id) = 0 THEN 0
    ELSE COALESCE(SUM(pm.points) / COUNT(pm.id), 0)
  END AS average_points,
  CASE
    WHEN COUNT(CASE WHEN pm.gross_score IS NOT NULL THEN 1 ELSE NULL END) = 0 THEN 0
    ELSE ROUND(AVG(pm.gross_score)::numeric, 1)
  END AS average_gross_score,
  CASE
    WHEN COUNT(CASE WHEN pm.net_score IS NOT NULL THEN 1 ELSE NULL END) = 0 THEN 0
    ELSE ROUND(AVG(pm.net_score)::numeric, 1)
  END AS average_net_score,
  RANK() OVER (ORDER BY COALESCE(SUM(pm.points), 0) DESC) AS rank
FROM players p
LEFT JOIN team_players tp ON p.id = tp.player_id
LEFT JOIN teams t ON tp.team_id = t.id
LEFT JOIN player_matches pm ON p.id = pm.player_id
LEFT JOIN matches m ON pm.match_id = m.id AND m.status = 'completed'
GROUP BY p.id, p.name, p.index, t.id, t.name
ORDER BY COALESCE(SUM(pm.points), 0) DESC;
```

**Usage:**
- Primary view for the leaderboard component
- Materialized for performance optimization with large datasets
- Should be refreshed after match data updates

## SQL Functions

### is_admin(p_player_id uuid)

Checks if a given player is an administrator. This function is marked as `SECURITY DEFINER` to bypass Row Level Security (RLS) policies, allowing it to securely check the `admins` table.

- **p_player_id**: The UUID of the player to check.
- **Returns**: `boolean` - `true` if the player is an admin, otherwise `false`.

## Foreign Key Relationships

The following foreign key relationships are defined in the database schema:

| Table | Column | References Table | References Column |
|-------|--------|-----------------|------------------|
| admins | player_id | players | id |
| course_data | course_id | courses | id |
| course_data | tee_id | tees | id |
| matches | away_team_id | teams | id |
| matches | course_id | courses | id |
| matches | home_team_id | teams | id |
| matches | season_id | seasons | id |
| player_matches | match_id | matches | id |
| player_matches | opponent_id | players | id |
| player_matches | player_id | players | id |
| player_matches | tee_id | tees | id |
| player_season_statistics | player_id | players | id |
| player_season_statistics | season_id | seasons | id |
| player_season_statistics | team_id | teams | id |
| player_statistics_base | player_id | players | id |
| scores | match_id | matches | id |
| scores | opponent_id | players | id |
| scores | player_id | players | id |
| team_players | player_id | players | id |
| team_players | team_id | teams | id |
| teams | season_id | seasons | id |
| tees | course_id | courses | id |
| tournament_players | player_id | players | id |
| tournament_players | team_id | tournament_teams | id |
| tournament_players | tournament_id | tournaments | id |
| tournament_rounds | tournament_id | tournaments | id |
| tournament_scores | player_id | players | id |
| tournament_scores | round_id | tournament_rounds | id |
| tournament_scores | team_id | tournament_teams | id |
| tournament_scores | tournament_id | tournaments | id |
| tournament_teams | tournament_id | tournaments | id |
| tournaments | course_id | courses | id |
| tournaments | season_id | seasons | id |

These foreign key relationships ensure referential integrity in the database and define the connections between related tables. They are crucial for understanding how data is related across the schema and for writing efficient queries using proper joins.

## Best Practices for Using the Database

### View Usage

1. **Always use purpose-built views instead of complex joins in application code:**
   - Use `player_matches_extended` when retrieving player match data rather than joining multiple tables
   - Use `match_details_view` when retrieving complete match information
   - Use `leaderboard_view` for player performance metrics and rankings

2. **Verify column availability in views:**
   - When querying views, verify that your query only references columns that actually exist in the view
   - Use the schema information in this document as a reference, but treat database error messages as the source of truth if discrepancies are found

3. **Handle view queries with appropriate fallbacks:**
   - When querying views like `player_matches_extended`, implement proper error handling and fallback to RPCs if needed
   - Example: `getPlayerMatchesByPlayerId` should first try the view, then fall back to an RPC call if an error occurs

### Performance Optimization

1. **Use materialized views for frequently accessed, computation-heavy data:**
   - The `leaderboard_view` is materialized for better performance
   - Remember to refresh materialized views after significant data changes using `refresh_leaderboard()`

2. **Leverage database indexes:**
   - Foreign key columns are automatically indexed
   - Additional indexes exist on frequently queried fields (email, player_id, team_id, etc.)

### Data Integrity

1. **Respect foreign key relationships:**
   - Always reference valid IDs when creating or updating records
   - Delete related records in the correct order to avoid constraint violations

2. **Use RPCs for complex operations:**
   - For operations that require complex logic or multiple steps, use the provided RPC functions
   - Example: Use `get_course_holes` instead of directly querying the course_data table

3. **Keep TypeScript interfaces aligned with database schema:**
   - Ensure TypeScript interfaces match the actual database columns
   - When views or tables are modified, update the corresponding TypeScript interfaces

### refresh_leaderboard()

Refreshes the materialized view that powers the leaderboard. This function should be called after any updates to player matches, scores, or team assignments to ensure the leaderboard shows current data.

```sql
CREATE OR REPLACE FUNCTION public.refresh_leaderboard()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    -- Refresh the materialized view that powers the leaderboard
    -- Using CONCURRENTLY to allow reads during refresh
    REFRESH MATERIALIZED VIEW CONCURRENTLY leaderboard_view;
    
    -- Log the refresh
    RAISE NOTICE 'Leaderboard view refreshed at %', NOW();
EXCEPTION
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Error refreshing leaderboard: %', SQLERRM;
END;
$$;
```
**Usage:**
```sql
SELECT refresh_leaderboard();
```

### get_tournament_teams_with_players()

Returns a list of teams and their players for a specific tournament, including team name, team captain, player name, player position, and player index.

```sql
CREATE OR REPLACE FUNCTION public.get_tournament_teams_with_players(p_tournament_id UUID)
RETURNS TABLE (
    team_id UUID,
    team_name TEXT,
    team_captain_id UUID,
    player_id UUID,
    player_name TEXT,
    player_position INTEGER,
    player_index NUMERIC
) 
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    RETURN QUERY
    SELECT 
        t.id AS team_id,
        t.name AS team_name,
        t.captain_id AS team_captain_id,
        p.id AS player_id,
        p.name AS player_name,
        tp.position AS player_position,
        p.index AS player_index
    FROM 
        teams t
    JOIN 
        team_players tp ON t.id = tp.team_id
    JOIN 
        players p ON tp.player_id = p.id
    WHERE 
        t.tournament_id = p_tournament_id
    ORDER BY 
        t.name, 
        tp.position;
END;
$$;
```

**Usage:**
```sql
SELECT * FROM public.get_tournament_teams_with_players('your_tournament_id_here');
```

### populate_upcoming_week_matches()

Populates the upcoming week matches table with the next week's matches.

```sql
CREATE OR REPLACE FUNCTION public.populate_player_matches_for_week(
    p_week_number INTEGER
) 
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_match RECORD;
    v_home_players RECORD;
    v_away_players RECORD;
    v_tee_time TIMESTAMP;
    v_tee_time_interval INTERVAL = '8 minutes'::INTERVAL;
    v_rotation_offset INTEGER;
    v_front_positions INTEGER[];
    v_back_positions INTEGER[];
    v_tee_id UUID;
    v_blue_tee_id UUID;
    v_white_tee_id UUID;
    v_course_id UUID;
    v_tee_time_counter INTEGER := 0;
    v_tee_time_slot INTERVAL := '16 minutes'::INTERVAL;  -- Time between groups
BEGIN
    -- Calculate rotation offset (alternates front/back every 2 weeks)
    v_rotation_offset := ((p_week_number - 1) / 2) % 2;
    
    -- Set front/back positions based on rotation
    IF v_rotation_offset = 0 THEN
        v_front_positions := ARRAY[1,2,3];
        v_back_positions := ARRAY[4,5,6];
    ELSE
        v_front_positions := ARRAY[4,5,6];
        v_back_positions := ARRAY[1,2,3];
    END IF;
    
    -- Process each match for the week
    FOR v_match IN 
        SELECT m.*, c.id as course_id
        FROM matches m
        JOIN courses c ON m.course_id = c.id
        WHERE m.week_number = p_week_number
        ORDER BY m.date, m.tee_time
    LOOP
        -- Get tee IDs for this course (using 'color' column instead of 'tee_color')
        SELECT id INTO v_blue_tee_id 
        FROM tees 
        WHERE course_id = v_match.course_id AND color = 'Blue' 
        LIMIT 1;
        
        SELECT id INTO v_white_tee_id 
        FROM tees 
        WHERE course_id = v_match.course_id AND color = 'White' 
        LIMIT 1;
        
        -- Set initial tee time for this match (default to 10:00 AM)
        v_tee_time := (v_match.date || ' 10:00:00')::TIMESTAMP;
        v_tee_time := v_tee_time + (v_tee_time_slot * v_tee_time_counter);
        v_tee_time_counter := v_tee_time_counter + 1;
        
        -- Process home team players
        FOR v_home_players IN
            SELECT tp.player_id, tp.position
            FROM team_players tp
            WHERE tp.team_id = v_match.home_team_id
            ORDER BY tp.position
            LIMIT 6  -- Only take first 6 players
        LOOP
            -- Find opponent from away team with same position
            SELECT tp.player_id INTO v_away_players
            FROM team_players tp
            WHERE tp.team_id = v_match.away_team_id
            AND tp.position = v_home_players.position
            LIMIT 1;
            
            -- Only proceed if we found an opponent
            CONTINUE WHEN v_away_players IS NULL;
            
            -- Determine if this position plays front or back and set tee time
            DECLARE
                v_nine_played TEXT;
                v_player_tee_time TIMESTAMP;
                v_tee_id_used UUID;
            BEGIN
                -- Assign tee time and nine based on position
                IF v_home_players.position = ANY(v_front_positions) THEN
                    v_nine_played := NinePlayed.Front;
                    v_player_tee_time := v_tee_time;
                ELSE
                    v_nine_played := NinePlayed.Back;
                    v_player_tee_time := v_tee_time + (v_tee_time_interval * 3);  -- Back nine starts after front nine
                END IF;
                
                -- Set tee color based on position (1-3: Blue, 4-6: White)
                IF v_home_players.position <= 3 THEN
                    v_tee_id_used := v_blue_tee_id;
                ELSE
                    v_tee_id_used := v_white_tee_id;
                END IF;
                
                -- Insert player match for home team player
                INSERT INTO player_matches (
                    match_id,
                    player_id,
                    opponent_id,
                    tee_time,
                    position,
                    nine_played,
                    tee_id,
                    created_at,
                    updated_at
                ) VALUES (
                    v_match.id,
                    v_home_players.player_id,
                    v_away_players.player_id,
                    v_player_tee_time::TEXT,
                    v_home_players.position,
                    v_nine_played,
                    v_tee_id_used,
                    NOW(),
                    NOW()
                );
                
                -- Insert player match for away team player (same tee time as home player)
                INSERT INTO player_matches (
                    match_id,
                    player_id,
                    opponent_id,
                    tee_time,
                    position,
                    nine_played,
                    tee_id,
                    created_at,
                    updated_at
                ) VALUES (
                    v_match.id,
                    v_away_players.player_id,
                    v_home_players.player_id,
                    v_player_tee_time::TEXT,  -- Same tee time as home player
                    v_home_players.position,  -- Same position as home player
                    v_nine_played,
                    v_tee_id_used,  -- Same tee as home player
                    NOW(),
                    NOW()
                );
            END;
        END LOOP;
        
        -- Update match status if it was just scheduled
        IF v_match.status = 'scheduled' THEN
            UPDATE matches 
            SET status = 'upcoming',
                updated_at = NOW()
            WHERE id = v_match.id;
        END IF;
    END LOOP;
    
    RAISE NOTICE 'Successfully populated player matches for week %', p_week_number;
EXCEPTION
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Error populating player matches for week %: %', p_week_number, SQLERRM;
END;
$$;

## Tournament Schema

The following tables support tournament functionality in the SAPS Golf App.

### tournaments

Stores information about golf tournaments.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | uuid_generate_v4() | Primary key |
| name | text | NO | | Tournament name |
| start_date | date | NO | | Tournament start date |
| end_date | date | YES | | Tournament end date |
| description | text | YES | | Tournament description |
| location | text | YES | | Tournament location |
| created_at | timestamp with time zone | YES | now() | Record creation timestamp |
| updated_at | timestamp with time zone | YES | now() | Record update timestamp |
| status | text | NO | 'upcoming'::text | Tournament status (upcoming/in_progress/completed/canceled) |
| course_id | uuid | NO | | Foreign key to courses.id |
| season_id | uuid | NO | | Foreign key to seasons.id |

**Relationships:**
- Belongs to `courses` (via `course_id`)
- Belongs to `seasons` (via `season_id`)
- Has many `tournament_teams`, `tournament_players`, `tournament_rounds`, and `tournament_scores`

### tournament_teams

Stores information about teams participating in tournaments.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| tournament_id | uuid | NO | | Foreign key to tournaments.id |
| team_id | uuid | NO | | Foreign key to teams.id |
| name | text | NO | | Team name for the tournament |
| position | integer | YES | | Seed or rank in the tournament |
| created_at | timestamp with time zone | YES | now() | Record creation timestamp |
| updated_at | timestamp with time zone | YES | now() | Record update timestamp |
| score | numeric | YES | 0 | Team's total score |
| points | numeric | YES | 0 | Team's total points |

**Relationships:**
- Belongs to `tournaments` (via `tournament_id`)
- Belongs to `teams` (via `team_id`)
- Has many `tournament_players`

### tournament_players

Stores information about players participating in tournaments.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| tournament_id | uuid | NO | | Foreign key to tournaments.id |
| tournament_team_id | uuid | YES | | Foreign key to tournament_teams.id |
| player_id | uuid | NO | | Foreign key to players.id |
| position | integer | YES | | Player's position/seed in the tournament |
| created_at | timestamp with time zone | YES | now() | Record creation timestamp |
| updated_at | timestamp with time zone | YES | now() | Record update timestamp |
| total_score | integer | YES | 0 | Player's total tournament score |
| total_points | numeric | YES | 0 | Player's total tournament points |
| handicap | numeric | YES | | Player's tournament handicap |
| status | text | NO | 'active'::text | Player status in tournament |

**Relationships:**
- Belongs to `tournaments` (via `tournament_id`)
- Belongs to `tournament_teams` (via `tournament_team_id`)
- Belongs to `players` (via `player_id`)
- Has many `tournament_scores`

### tournament_rounds

Stores information about rounds within a tournament.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| tournament_id | uuid | NO | | Foreign key to tournaments.id |
| round_number | integer | NO | | Round number within tournament |
| date | date | NO | | Date of the round |
| created_at | timestamp with time zone | YES | now() | Record creation timestamp |
| updated_at | timestamp with time zone | YES | now() | Record update timestamp |
| status | text | NO | 'upcoming'::text | Round status (upcoming/in_progress/completed) |
| tee_id | uuid | YES | | Foreign key to tees.id |
| course_id | uuid | YES | | Foreign key to courses.id |

**Relationships:**
- Belongs to `tournaments` (via `tournament_id`)
- Belongs to `courses` (via `course_id`)
- Belongs to `tees` (via `tee_id`)
- Has many `tournament_scores`

### tournament_scores

Stores individual scores for players in tournament rounds.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| tournament_id | uuid | NO | | Foreign key to tournaments.id |
| tournament_round_id | uuid | NO | | Foreign key to tournament_rounds.id |
| tournament_player_id | uuid | NO | | Foreign key to tournament_players.id |
| gross_score | integer | YES | | Player's gross score for the round |
| net_score | integer | YES | | Player's net score for the round |
| created_at | timestamp with time zone | YES | now() | Record creation timestamp |
| updated_at | timestamp with time zone | YES | now() | Record update timestamp |
| points | numeric | YES | 0 | Points earned in this round |

**Relationships:**
- Belongs to `tournaments` (via `tournament_id`)
- Belongs to `tournament_rounds` (via `tournament_round_id`)
- Belongs to `tournament_players` (via `tournament_player_id`)
```

**Usage:**
```sql
SELECT populate_player_matches_for_week(1);
```

### player_next_match_view

A view that provides data for a player's next match, prioritizing InProgress matches over upcoming ones.

| Column | Type | Nullable | Description |
|--------|------|----------|-------------|
| player_match_id | uuid | NO | Primary key from player_matches |
| player_id | uuid | NO | Foreign key to players.id |
| opponent_id | uuid | YES | Foreign key to players.id |
| tee_time | text | YES | Scheduled tee time |
| nine_played | text | YES | Which nine holes played (front/back) |
| tee_id | uuid | YES | Foreign key to tees.id |
| position | integer | YES | Player's position within team |
| match_id | uuid | NO | Foreign key to matches.id |
| date | date | NO | Date of the match |
| course_id | uuid | NO | Foreign key to courses.id |
| status | text | NO | Match status (e.g., InProgress, Upcoming) |
| week_number | integer | YES | Week number in the season |
| course_name | text | NO | Name of the course |
| player_name | text | NO | Name of the player |
| player_handicap | numeric | YES | Player's handicap index |
| opponent_name | text | YES | Name of the opponent |
| opponent_handicap | numeric | YES | Opponent's handicap index |
| team_id | uuid | YES | Player's team ID |
| team_name | text | YES | Player's team name |
| opponent_team_id | uuid | YES | Opponent's team ID |
| opponent_team_name | text | YES | Opponent's team name |
| status_priority | integer | NO | Priority value for match status (lower = higher priority) |

**SQL Definition (simplified):**
```sql
SELECT 
  pm.id as player_match_id,
  pm.player_id,
  pm.opponent_id,
  pm.tee_time,
  pm.nine_played,
  pm.tee_id,
  pm.position,
  m.id as match_id,
  m.date,
  m.course_id,
  m.status,
  m.week_number,
  c.name as course_name,
  p.name as player_name,
  p.index as player_handicap,
  o.name as opponent_name,
  o.index as opponent_handicap,
  pt.team_id,
  pt.team_name,
  ot.team_id as opponent_team_id,
  ot.team_name as opponent_team_name,
  CASE 
    WHEN m.status = 'InProgress' THEN 1
    WHEN m.status = 'Upcoming' OR m.status = 'Pending' THEN 2
    ELSE 3
  END as status_priority
FROM player_matches pm
JOIN matches m ON pm.match_id = m.id
JOIN courses c ON m.course_id = c.id
JOIN players p ON pm.player_id = p.id
LEFT JOIN players o ON pm.opponent_id = o.id
/* Additional joins for team information omitted for brevity */
WHERE m.status != 'Completed'
ORDER BY status_priority, m.date;
```

**Usage:**
- Used by the Dashboard to display the player's next match
- Prioritizes InProgress matches over upcoming matches
- Excludes completed matches entirely

### get_player_next_match RPC function

A stored procedure that returns the next match for a specific player, prioritizing InProgress matches over upcoming ones.

**Parameters:**
- `p_player_id` (uuid): The ID of the player to get the next match for

**Returns:**
A single row from the player_next_match_view for the specified player.

**SQL Definition (simplified):**
```sql
CREATE OR REPLACE FUNCTION get_player_next_match(p_player_id UUID)
RETURNS TABLE (
  player_match_id UUID,
  player_id UUID,
  opponent_id UUID,
  tee_time TEXT,
  nine_played TEXT,
  tee_id UUID,
  position INTEGER,
  match_id UUID,
  date DATE,
  course_id UUID,
  status TEXT,
  week_number INTEGER,
  course_name TEXT,
  player_name TEXT,
  player_handicap NUMERIC,
  opponent_name TEXT,
  opponent_handicap NUMERIC,
  team_id UUID,
  team_name TEXT,
  opponent_team_id UUID,
  opponent_team_name TEXT,
  status_priority INTEGER
) 
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY 
  SELECT * FROM player_next_match_view
  WHERE player_id = p_player_id
  ORDER BY status_priority, date
  LIMIT 1;
END;
$$;
```

**Usage:**
```sql
SELECT * FROM get_player_next_match('some-player-uuid-here');
```

## Player Statistics Functions

The following functions manage the new player statistics and leaderboard system. These functions automatically calculate and maintain player performance data from completed matches.

### update_player_statistics_on_match_completion

Trigger function that automatically updates player statistics when a match is completed. This function is called by database triggers when the status of a match changes to 'completed'.

**Parameters:**
- Trigger function (no direct parameters)

**Returns:** TRIGGER

**SQL Definition:**
```sql
CREATE OR REPLACE FUNCTION update_player_statistics_on_match_completion()
RETURNS TRIGGER AS $$
BEGIN
    -- Update player_statistics_base when player_matches status changes to 'completed'
    PERFORM refresh_player_statistics_base(NEW.player_id);
    PERFORM refresh_player_season_statistics(NEW.player_id, NEW.season_id);
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
```

### refresh_player_statistics_base

Refreshes the aggregated statistics for a specific player in the `player_statistics_base` table. This function calculates overall performance metrics from all completed matches.

**Parameters:**
- `p_player_id` (uuid): The ID of the player to refresh statistics for

**Returns:** VOID

**SQL Definition:**
```sql
CREATE OR REPLACE FUNCTION refresh_player_statistics_base(p_player_id UUID)
RETURNS VOID AS $$
DECLARE
    v_stats RECORD;
BEGIN
    -- Calculate aggregated statistics from player_matches_extended for completed matches
    SELECT 
        COUNT(*) as matches_played,
        COALESCE(SUM(total_points_earned), 0) as total_points,
        COALESCE(AVG(total_points_earned), 0) as average_points,
        COALESCE(AVG(total_gross_score), 0) as average_gross_score,
        COALESCE(AVG(total_net_score), 0) as average_net_score
    INTO v_stats
    FROM player_matches_extended pme
    JOIN matches m ON pme.match_id = m.id
    WHERE pme.player_id = p_player_id 
    AND m.status = 'completed'
    AND pme.total_gross_score IS NOT NULL;

    -- Upsert into player_statistics_base
    INSERT INTO player_statistics_base (
        player_id,
        player_name,
        matches_played,
        total_points,
        average_points,
        average_gross_score,
        average_net_score,
        position,
        updated_at
    )
    SELECT 
        p_player_id,
        p.name,
        v_stats.matches_played,
        v_stats.total_points,
        v_stats.average_points,
        v_stats.average_gross_score,
        v_stats.average_net_score,
        0, -- Position will be calculated separately
        NOW()
    FROM players p
    WHERE p.id = p_player_id
    ON CONFLICT (player_id) 
    DO UPDATE SET
        player_name = EXCLUDED.player_name,
        matches_played = EXCLUDED.matches_played,
        total_points = EXCLUDED.total_points,
        average_points = EXCLUDED.average_points,
        average_gross_score = EXCLUDED.average_gross_score,
        average_net_score = EXCLUDED.average_net_score,
        updated_at = NOW();

    -- Update positions for all players (simple ranking by total points)
    WITH ranked_players AS (
        SELECT 
            player_id,
            ROW_NUMBER() OVER (ORDER BY total_points DESC, average_points DESC) as new_position
        FROM player_statistics_base
    )
    UPDATE player_statistics_base psb
    SET position = rp.new_position
    FROM ranked_players rp
    WHERE psb.player_id = rp.player_id;

END;
$$ LANGUAGE plpgsql;
```

### refresh_player_season_statistics

Refreshes the season-specific statistics for a player in the `player_season_statistics` table. This function calculates performance metrics for a specific season and updates rankings.

**Parameters:**
- `p_player_id` (uuid): The ID of the player to refresh statistics for
- `p_season_id` (uuid): The ID of the season to calculate statistics for

**Returns:** VOID

**SQL Definition:**
```sql
CREATE OR REPLACE FUNCTION refresh_player_season_statistics(p_player_id UUID, p_season_id UUID)
RETURNS VOID AS $$
DECLARE
    v_stats RECORD;
    v_team_id UUID;
BEGIN
    -- Get player's team for this season
    SELECT tp.team_id INTO v_team_id
    FROM team_players tp
    WHERE tp.player_id = p_player_id
    AND tp.season_id = p_season_id
    LIMIT 1;

    -- Calculate season-specific statistics
    SELECT 
        COUNT(*) as matches_played,
        COUNT(CASE WHEN pme.total_points_earned > pme.opponent_points_earned THEN 1 END) as matches_won,
        COALESCE(SUM(pme.total_points_earned), 0) as total_points,
        COALESCE(AVG(pme.total_points_earned), 0) as average_points,
        COALESCE(AVG(pme.total_gross_score), 0) as average_gross_score,
        COALESCE(AVG(pme.total_net_score), 0) as average_net_score,
        COALESCE(MIN(pme.total_gross_score), 0) as low_gross_score,
        COALESCE(MIN(pme.total_net_score), 0) as low_net_score
    INTO v_stats
    FROM player_matches_extended pme
    JOIN matches m ON pme.match_id = m.id
    WHERE pme.player_id = p_player_id 
    AND m.season_id = p_season_id
    AND m.status = 'completed'
    AND pme.total_gross_score IS NOT NULL;

    -- Upsert into player_season_statistics
    INSERT INTO player_season_statistics (
        player_id,
        season_id,
        team_id,
        player_name,
        team_name,
        matches_played,
        matches_won,
        total_points,
        average_points,
        average_gross_score,
        average_net_score,
        low_gross_score,
        low_net_score,
        final_rank
    )
    SELECT 
        p_player_id,
        p_season_id,
        COALESCE(v_team_id, '00000000-0000-0000-0000-000000000000'::uuid),
        p.name,
        COALESCE(t.name, 'No Team'),
        v_stats.matches_played,
        v_stats.matches_won,
        v_stats.total_points,
        v_stats.average_points,
        v_stats.average_gross_score,
        v_stats.average_net_score,
        v_stats.low_gross_score,
        v_stats.low_net_score,
        0 -- Rank will be calculated separately
    FROM players p
    LEFT JOIN teams t ON t.id = v_team_id
    WHERE p.id = p_player_id
    ON CONFLICT (player_id, season_id) 
    DO UPDATE SET
        team_id = EXCLUDED.team_id,
        player_name = EXCLUDED.player_name,
        team_name = EXCLUDED.team_name,
        matches_played = EXCLUDED.matches_played,
        matches_won = EXCLUDED.matches_won,
        total_points = EXCLUDED.total_points,
        average_points = EXCLUDED.average_points,
        average_gross_score = EXCLUDED.average_gross_score,
        average_net_score = EXCLUDED.average_net_score,
        low_gross_score = EXCLUDED.low_gross_score,
        low_net_score = EXCLUDED.low_net_score;

    -- Update rankings for this season
    PERFORM recalculate_season_rankings(p_season_id);

END;
$$ LANGUAGE plpgsql;
```

### recalculate_season_rankings

Recalculates the final rankings for all players in a specific season. This function updates the `final_rank` field in the `player_season_statistics` table based on performance metrics.

**Parameters:**
- `p_season_id` (uuid): The ID of the season to recalculate rankings for

**Returns:** VOID

**SQL Definition:**
```sql
CREATE OR REPLACE FUNCTION recalculate_season_rankings(p_season_id UUID)
RETURNS VOID AS $$
BEGIN
    -- Update final_rank for all players in the season
    WITH ranked_players AS (
        SELECT 
            player_id,
            ROW_NUMBER() OVER (
                ORDER BY total_points DESC, 
                         average_points DESC, 
                         matches_won DESC,
                         low_net_score ASC
            ) as new_rank
        FROM player_season_statistics
        WHERE season_id = p_season_id
    )
    UPDATE player_season_statistics pss
    SET final_rank = rp.new_rank
    FROM ranked_players rp
    WHERE pss.player_id = rp.player_id
    AND pss.season_id = p_season_id;

END;
$$ LANGUAGE plpgsql;
```

**Usage Examples:**
```sql
-- Manually refresh statistics for a specific player
SELECT refresh_player_statistics_base('player-uuid-here');

-- Refresh season statistics for a player
SELECT refresh_player_season_statistics('player-uuid-here', 'season-uuid-here');

-- Recalculate rankings for a season
SELECT recalculate_season_rankings('season-uuid-here');

-- Set up trigger to automatically update statistics on match completion
CREATE TRIGGER trigger_update_player_statistics
    AFTER UPDATE OF status ON matches
    FOR EACH ROW
    WHEN (NEW.status = 'completed' AND OLD.status != 'completed')
    EXECUTE FUNCTION update_player_statistics_on_match_completion();
```
