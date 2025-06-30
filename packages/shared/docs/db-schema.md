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
| status | text | NO | 'scheduled'::text | Match status (scheduled/in_progress/completed/canceled) |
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
- Status values should be one of: 'scheduled', 'in_progress', 'completed', 'canceled'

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
| player_hcp | integer | YES | | Player's handicap for this match |
| opponent_hcp | integer | YES | | Opponent's handicap for this match |
| opponent_gross_score | integer | YES | | Opponent's gross score |
| opponent_net_score | integer | YES | | Opponent's net score |
| opponent_points | numeric | YES | | Opponent's points |
| tee_id | uuid | YES | | Foreign key to tees.id |
| position | integer | YES | | Player's position within team |
| nine_played | text | NO | | Which nine holes played (front/back) |
| tee_time | text | YES | | Scheduled tee time |

**Relationships:**
- Belongs to `matches` (via `match_id`)
- Belongs to `players` (via `player_id` and `opponent_id`)
- Belongs to `tees` (via `tee_id`)
- Has many `scores`

### player_matches_extended

A comprehensive view that joins player_matches with related data from other tables.

| Column | Type | Nullable | Description |
|--------|------|----------|-------------|
| id | uuid | YES | Primary key from player_matches |
| match_id | uuid | YES | Foreign key to matches.id |
| player_id | uuid | YES | Foreign key to players.id |
| opponent_id | uuid | YES | Foreign key to players.id |
| updated_at | timestamp with time zone | YES | Record update timestamp |
| date | date | YES | Match date |
| week_number | integer | YES | Week number in season |
| course_id | uuid | YES | Foreign key to courses.id |
| player_index | numeric | YES | Player's handicap index |
| opponent_index | numeric | YES | Opponent's handicap index |
| team_id | uuid | YES | Player's team ID |
| opponent_team_id | uuid | YES | Opponent's team ID |
| opponent_actual_team_id | uuid | YES | Actual team ID of the opponent |
| tee_id | uuid | YES | Foreign key to tees.id |
| position | integer | YES | Player's position within team |
| gross_score | integer | YES | Player's gross score |
| net_score | integer | YES | Player's net score |
| points | numeric | YES | Points earned in match |
| opponent_gross_score | integer | YES | Opponent's gross score |
| opponent_net_score | integer | YES | Opponent's net score |
| opponent_points | numeric | YES | Opponent's points |
| created_at | timestamp with time zone | YES | Record creation timestamp |
| tee_time | text | YES | Scheduled tee time |
| player_name | text | YES | Player's full name |
| nine_played | text | YES | Which nine holes played (front/back) |
| team_name | text | YES | Player's team name |
| opponent_name | text | YES | Opponent's full name |
| status | text | YES | Match status |
| opponent_actual_team_name | text | YES | Actual team name of the opponent |
| course_name | text | YES | Name of the course |
| opponent_team_name | text | YES | Opponent's team name |

**Relationships:**
- Joins data from `player_matches`, `matches`, `players`, `teams`, `seasons`, and `courses`
- Provides a comprehensive view of match data with related information for easier querying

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
| Position  | integer | YES | 0 | Player position (1-6) |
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

## SQL Functions

### is_admin(p_player_id uuid)

Checks if a given player is an administrator. This function is marked as `SECURITY DEFINER` to bypass Row Level Security (RLS) policies, allowing it to securely check the `admins` table.

- **p_player_id**: The UUID of the player to check.
- **Returns**: `boolean` - `true` if the player is an admin, otherwise `false`.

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
            SET status = 'pending',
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
```

**Usage:**
```sql
SELECT populate_player_matches_for_week(1);
```
