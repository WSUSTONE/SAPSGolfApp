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
- **scores** - Individual hole scores
- **seasons** - Season information
- **teams** - Team information
- **team_players** - Player assignments to teams
- **player_statistics_base** - Player performance statistics
- **player_season_statistics** - Season-specific player statistics
- **tees** - Tee information for courses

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

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | uuid_generate_v4() | Primary key |
| date | date | NO | | Match date |
| season_id | uuid | NO | | Foreign key to seasons.id |
| home_team_id | uuid | NO | | Foreign key to teams.id |
| away_team_id | uuid | NO | | Foreign key to teams.id |
| course | text | NO | | Course name |
| tee_time | text | YES | | Scheduled tee time |
| status | text | NO | 'scheduled'::text | Match status |
| week_number | integer | NO | | Week number in season |
| created_at | timestamp with time zone | YES | now() | Record creation timestamp |
| updated_at | timestamp with time zone | YES | now() | Record update timestamp |
| home_team_score | numeric | YES | 0 | Home team's total points |
| away_team_score | numeric | YES | 0 | Away team's total points |
| front_back_ind | text | YES | | Front/back nine indicator |
| course_id | uuid | NO | | Foreign key to courses.id |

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
| nine_played | text | NO | | Which nine holes played (front/back) |
| opponent_gross_score | integer | YES | | Opponent's gross score |
| opponent_net_score | integer | YES | | Opponent's net score |
| opponent_points | numeric | YES | | Opponent's points |
| tee_id | uuid | YES | | Foreign key to tees.id |
| team_id | uuid | YES | | Team ID for this player |
| position | integer | YES | | Player's position within team |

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
| rank | integer | YES | 0 | Player rank |
| created_at | timestamp with time zone | YES | now() | Record creation timestamp |
| updated_at | timestamp with time zone | YES | now() | Record update timestamp |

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

### player_matches_extended

Pre-joins player, team, and match data to avoid complex joins.

### leaderboard_view (Materialized)

Materialized view that combines player statistics with team info.

## SQL Functions

The database leverages the following SQL functions to handle complex operations:

### Admin Functions

#### admin_update_team_matches(team_id_1 UUID, team_id_2 UUID, match_date DATE DEFAULT NULL)

Updates player matches for specific teams, optionally filtering by date.

#### is_admin()

Returns true if the current user has admin role.

#### is_player_admin(player_id_param UUID)

Checks if a player is in the admins table.

### Match Management

#### populate_player_matches(match_id_param UUID, nine_played_front_ranks INTEGER[] DEFAULT NULL)

Populates the player_matches table for a given match, determining which players play which nine holes.

Example usage:
```sql
-- Week 1-2 logic (positions 1-3 front, 4-6 back)
SELECT populate_player_matches('match-uuid-here', ARRAY[1, 2, 3]);

-- Week 3-4 logic (positions 4-6 front, 1-3 back)
SELECT populate_player_matches('match-uuid-here', ARRAY[4, 5, 6]);
```

#### populate_match_with_rotation(match_id_param UUID)

Populates player matches using the rotation system based on match date and course.

#### populate_upcoming_week_matches()

Automatically populates player matches for all scheduled matches in the upcoming week.

#### get_front_nine_ranks(match_date DATE, course_name TEXT)

Determines which ranks should play the front nine based on the week number.

#### update_player_matches_for_team(team_id_param UUID)

Updates player matches when team player ranks change.

### Player Data Functions

#### get_player_by_email(email_param TEXT)

Retrieves player data by email address.

#### get_player_by_id(player_id_param UUID)

Retrieves player data by player ID.

#### get_upcoming_match_for_player(player_id_param UUID)

Gets the next upcoming match for a specific player.

### Score Management

#### update_team_scores(match_id_param UUID)

Updates team scores based on player match points.

#### update_match_team_scores() (trigger function)

Trigger to update match team scores whenever player match data changes.

#### sync_opponent_scores() (trigger function)

Keeps opponent score records in sync.

### Statistics Management

#### calculate_season_statistics(p_season_id UUID, p_player_id UUID)

Calculates detailed statistics for a player in a specific season.

#### calculate_all_season_statistics(p_season_id UUID)

Calculates statistics for all players in a given season.

#### update_player_statistics() (trigger function)

Updates player statistics when player match data changes.

#### refresh_all_statistics()

Refreshes all statistics and materialized views.

```sql
SELECT refresh_all_statistics();
```

#### refresh_leaderboard()

Refreshes only the leaderboard materialized view.

```sql
SELECT refresh_leaderboard();
```

### System/Utility Functions

#### update_modified_column() (trigger function)

Updates the updated_at timestamp when a record is modified.

#### update_match_results_updated_at() (trigger function)

Updates the updated_at timestamp for match results.
