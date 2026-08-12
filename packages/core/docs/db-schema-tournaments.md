# Tournament Database Schema

> Extracted from `db-schema.md` — all tournament-related tables live here.

The following tables support tournament functionality in the SAPS Golf App. Tournaments come in two format categories:
- **Individual** (stroke play) — uses `tournament_rounds` + `tournament_scores` + `tournament_individual_configs`
- **Team Cup** — uses `tournament_days` + `tournament_sessions` + `tournament_session_matches` + `tournament_match_results` + `tournament_player_match_scores`

Both formats share `tournaments`, `tournament_teams`, and `tournament_players`.

---

## tournaments

Stores information about golf tournaments.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | uuid_generate_v4() | Primary key |
| name | text | NO | | Tournament name |
| description | text | YES | | Tournament description |
| season_id | uuid | YES | | Foreign key to seasons.id |
| start_date | date | NO | | Tournament start date |
| end_date | date | NO | | Tournament end date |
| status | text | NO | 'scheduled' | Tournament status (scheduled/in_progress/completed) |
| scoring_type | text | NO | | Scoring type (net, gross, best_ball_2, best_ball_4, scramble_2, scramble_4, step_away_scramble, stableford_2, stableford_4) |
| team_size | integer | YES | | Team size (2 or 4) |
| course_id | uuid | YES | | Foreign key to courses.id |
| created_at | timestamptz | YES | now() | Record creation timestamp |
| updated_at | timestamptz | YES | now() | Record update timestamp |
| user_id | uuid | YES | | Foreign key to auth.users.id (creator) |
| format_category | tournament_format_category | NO | 'individual' | individual or team_cup |
| format_subtype | tournament_format_subtype | NO | 'stroke_play' | stroke_play, match_play, etc. |
| is_registration_open | boolean | NO | false | Whether registration is open |
| max_participants | integer | YES | | Maximum number of participants |
| entry_fee | integer | YES | | Entry fee in dollars |
| registration_deadline | date | YES | | Registration deadline |
| is_test | boolean | NO | false | Flag to mark test tournaments |

**Relationships:**
- Belongs to `seasons` (via `season_id`) ON DELETE CASCADE
- Belongs to `courses` (via `course_id`) ON DELETE SET NULL
- Belongs to `auth.users` (via `user_id`)
- Has many `tournament_teams`, `tournament_players`, `tournament_rounds`, `tournament_scores`, `tournament_days`

**Constraints:**
- `status` CHECK: IN ('scheduled', 'in_progress', 'completed')
- `scoring_type` CHECK: IN ('net', 'gross', 'best_ball_2', 'best_ball_4', 'scramble_2', 'scramble_4', 'step_away_scramble', 'stableford_2', 'stableford_4')
- `team_size` CHECK: IN (2, 4)

---

## Shared Tables

### tournament_teams

Stores information about teams participating in tournaments.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| tournament_id | uuid | NO | | Foreign key to tournaments.id |
| team_id | uuid | NO | | Foreign key to teams.id |
| name | text | NO | | Team name for the tournament |
| position | integer | YES | | Seed or rank in the tournament |
| created_at | timestamptz | YES | now() | Record creation timestamp |
| updated_at | timestamptz | YES | now() | Record update timestamp |
| score | numeric | YES | 0 | Team's total score |
| points | numeric | YES | 0 | Team's total points |
| points_to_win | numeric(5,2) | YES | | Points needed for this team to win |
| is_defending_champion | boolean | YES | false | True if this team won the previous year |
| current_points | numeric(6,2) | YES | 0 | Running total of points earned |
| color | text | YES | | Hex color code for team display |

**Relationships:**
- Belongs to `tournaments` (via `tournament_id`)
- Belongs to `teams` (via `team_id`)
- Has many `tournament_players`

**Notes:**
- For Team Cup events, `points_to_win` allows different targets per team (defending champion advantage)
- `current_points` is automatically updated via trigger when match results are saved

### tournament_players

Stores information about players participating in tournaments.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | uuid_generate_v4() | Primary key |
| tournament_id | uuid | NO | | Foreign key to tournaments.id |
| player_id | uuid | NO | | Foreign key to players.id |
| team_id | uuid | YES | | Foreign key to tournament_teams.id |
| index_override | numeric(4,1) | YES | | Player's handicap index override |
| total_score | integer | YES | | Player's total tournament score |
| position | integer | YES | | Player's position/ranking |
| created_at | timestamptz | YES | now() | Record creation timestamp |
| updated_at | timestamptz | YES | now() | Record update timestamp |
| is_active | boolean | NO | true | Whether the player is active |

**Relationships:**
- Belongs to `tournaments` (via `tournament_id`) ON DELETE CASCADE
- Belongs to `players` (via `player_id`) ON DELETE CASCADE
- Belongs to `tournament_teams` (via `team_id`) ON DELETE SET NULL

**Constraints:**
- Unique on `(tournament_id, player_id)`

---

## Individual (Stroke Play) Tables

### tournament_rounds

Stores information about rounds within a tournament.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | uuid_generate_v4() | Primary key |
| tournament_id | uuid | NO | | Foreign key to tournaments.id |
| round_number | integer | NO | | Round number within tournament |
| date | date | NO | | Date of the round |
| status | text | NO | 'scheduled' | Round status (scheduled/in_progress/completed) |
| created_at | timestamptz | YES | now() | Record creation timestamp |
| updated_at | timestamptz | YES | now() | Record update timestamp |

**Relationships:**
- Belongs to `tournaments` (via `tournament_id`) ON DELETE CASCADE
- Has many `tournament_scores`

**Constraints:**
- Unique on `(tournament_id, round_number)`
- `status` CHECK: IN ('scheduled', 'in_progress', 'completed')

### tournament_round_teams

Tracks which teams are assigned to each tournament round and (optionally) the tee time for each assigned group/team.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| round_id | uuid | NO | | Foreign key to tournament_rounds.id |
| team_id | uuid | NO | | Foreign key to tournament_teams.id |
| tee_time | time | YES | | Tee time for this round's team/group |
| created_at | timestamptz | NO | now() | Record creation timestamp |

**Relationships:**
- Belongs to `tournament_rounds` (via `round_id`) ON DELETE CASCADE
- Belongs to `tournament_teams` (via `team_id`) ON DELETE CASCADE

**Constraints:**
- Unique on `(round_id, team_id)`

**Notes:**
- If no rows exist for a round, all tournament teams are assumed to be playing.
- `tee_time` is optional so teams can be assigned before tee sheet details are finalized.

### tournament_scores

Stores hole-by-hole scores for players in tournament rounds.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | uuid_generate_v4() | Primary key |
| tournament_id | uuid | NO | | Foreign key to tournaments.id |
| round_id | uuid | NO | | Foreign key to tournament_rounds.id |
| player_id | uuid | NO | | Foreign key to players.id |
| team_id | uuid | YES | | Foreign key to tournament_teams.id |
| hole_number | integer | NO | | Hole number (1-18) |
| score | integer | NO | | Player's score for this hole |
| created_at | timestamptz | YES | now() | Record creation timestamp |
| updated_at | timestamptz | YES | now() | Record update timestamp |

**Relationships:**
- Belongs to `tournaments` (via `tournament_id`) ON DELETE CASCADE
- Belongs to `tournament_rounds` (via `round_id`) ON DELETE CASCADE
- Belongs to `players` (via `player_id`) ON DELETE CASCADE
- Belongs to `tournament_teams` (via `team_id`) ON DELETE SET NULL

**Constraints:**
- Unique on `(round_id, player_id, hole_number)`
- `hole_number` CHECK: between 1 and 18

**Triggers:**
- `trigger_update_index_on_tournament_score`: AFTER INSERT/UPDATE calls `trg_update_index_on_tournament_score()`

### tournament_individual_configs

Stores configuration specific to individual (stroke play) tournaments.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| tournament_id | uuid | NO | | Primary key, foreign key to tournaments.id |
| tee_time_interval_minutes | integer | YES | | Minutes between tee times |
| cut_line | integer | YES | | Cut line position |
| handicap_adjustment_rule | text | YES | | Rule for handicap adjustments |
| notes | text | YES | | Additional notes |
| hole_count | text | YES | | '9' or '18' — holes played for scramble tournaments |
| nine_hole_selection | text | YES | | 'front' or 'back' — which 9 holes when hole_count = '9' |
| max_handicap | integer | YES | | Maximum course handicap allowed per player. NULL = no cap |
| scramble_percentages | jsonb | YES | | Custom scramble handicap % array, ordered lowest-to-highest index (e.g. [0.25, 0.20, 0.15, 0.10] for scramble_4). NULL falls back to USGA defaults from `getScramblePercentages()` |
| created_at | timestamptz | NO | now() | Record creation timestamp |
| updated_at | timestamptz | NO | now() | Record update timestamp |

**Relationships:**
- Belongs to `tournaments` (via `tournament_id`) ON DELETE CASCADE

---

## Team Cup Tables

### tournament_days

Stores information about days within a tournament.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| tournament_id | uuid | NO | | Foreign key to tournaments.id |
| day_number | smallint | NO | | Day number (must be > 0) |
| date | date | YES | | Date of this tournament day |
| sessions_count | smallint | NO | 0 | Number of sessions on this day |
| created_at | timestamptz | NO | now() | Record creation timestamp |
| updated_at | timestamptz | NO | now() | Record update timestamp |
| course_id | uuid | YES | | Foreign key to courses.id |

**Relationships:**
- Belongs to `tournaments` (via `tournament_id`) ON DELETE CASCADE
- Belongs to `courses` (via `course_id`)
- Has many `tournament_sessions`

**Constraints:**
- Unique on `(tournament_id, day_number)`
- `day_number` CHECK: > 0
- `sessions_count` CHECK: >= 0

### tournament_sessions

Stores information about sessions within a tournament day.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| tournament_day_id | uuid | NO | | Foreign key to tournament_days.id |
| session_number | smallint | NO | | Session number within the day |
| name | text | NO | | Session name (e.g., "Morning Foursomes") |
| match_format | text | NO | | Format for matches (e.g., foursomes, four_ball, singles) |
| is_team_format | boolean | NO | false | Whether this is a team format session |
| max_matches | smallint | YES | | Maximum number of matches in this session |
| points_per_match | numeric(5,2) | NO | 1.0 | Points available per match |
| created_at | timestamptz | NO | now() | Record creation timestamp |
| updated_at | timestamptz | NO | now() | Record update timestamp |
| course_id | uuid | YES | | Foreign key to courses.id |

**Relationships:**
- Belongs to `tournament_days` (via `tournament_day_id`) ON DELETE CASCADE
- Belongs to `courses` (via `course_id`)
- Has many `tournament_session_matches`

**Constraints:**
- Unique on `(tournament_day_id, session_number)`
- `session_number` CHECK: > 0
- `max_matches` CHECK: NULL or > 0

### tournament_session_matches

Stores individual matches within a tournament session.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| tournament_id | uuid | NO | | Foreign key to tournaments.id |
| tournament_day_id | uuid | NO | | Foreign key to tournament_days.id |
| tournament_session_id | uuid | NO | | Foreign key to tournament_sessions.id |
| sequence_number | integer | NO | 1 | Match sequence within session |
| home_team_id | uuid | NO | | Foreign key to tournament_teams.id |
| away_team_id | uuid | NO | | Foreign key to tournament_teams.id |
| match_format | text | NO | | Match format |
| course_id | uuid | YES | | Foreign key to courses.id |
| points_per_match | numeric(5,2) | NO | 1.0 | Points available for this match |
| metadata | jsonb | NO | '{}' | Additional match metadata |
| created_at | timestamptz | NO | now() | Record creation timestamp |
| updated_at | timestamptz | NO | now() | Record update timestamp |
| tee_time | time | YES | | Tee time for this match |

**Relationships:**
- Belongs to `tournaments` (via `tournament_id`) ON DELETE CASCADE
- Belongs to `tournament_days` (via `tournament_day_id`) ON DELETE CASCADE
- Belongs to `tournament_sessions` (via `tournament_session_id`) ON DELETE CASCADE
- Belongs to `tournament_teams` (via `home_team_id`) ON DELETE CASCADE
- Belongs to `tournament_teams` (via `away_team_id`) ON DELETE CASCADE
- Belongs to `courses` (via `course_id`)

**Constraints:**
- Unique on `(tournament_session_id, sequence_number)`

### tournament_match_results

Stores results for team-based tournament matches.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| session_match_id | uuid | NO | | Foreign key to tournament_session_matches.id (unique) |
| tournament_id | uuid | NO | | Foreign key to tournaments.id |
| match_format | text | NO | | Match format used |
| handicap_format | text | NO | | Handicap format used |
| home_team_id | uuid | NO | | Foreign key to tournament_teams.id |
| home_team_gross | integer | YES | | Home team gross score |
| home_team_net | integer | YES | | Home team net score |
| home_team_handicap | numeric(5,2) | YES | | Home team handicap |
| away_team_id | uuid | NO | | Foreign key to tournament_teams.id |
| away_team_gross | integer | YES | | Away team gross score |
| away_team_net | integer | YES | | Away team net score |
| away_team_handicap | numeric(5,2) | YES | | Away team handicap |
| winning_team_id | uuid | YES | | Foreign key to tournament_teams.id |
| home_team_points | numeric(5,2) | NO | 0 | Points earned by home team |
| away_team_points | numeric(5,2) | NO | 0 | Points earned by away team |
| points_available | numeric(5,2) | NO | 1 | Total points available |
| status | text | NO | 'pending' | Result status |
| completed_at | timestamptz | YES | | When the match was completed |
| notes | text | YES | | Additional notes |
| metadata | jsonb | YES | '{}' | Additional metadata |
| created_at | timestamptz | NO | now() | Record creation timestamp |
| updated_at | timestamptz | NO | now() | Record update timestamp |
| home_confirmed_at | timestamptz | YES | | When home team confirmed |
| home_confirmed_by | uuid | YES | | Foreign key to players.id |
| away_confirmed_at | timestamptz | YES | | When away team confirmed |
| away_confirmed_by | uuid | YES | | Foreign key to players.id |

**Relationships:**
- Belongs to `tournament_session_matches` (via `session_match_id`) ON DELETE CASCADE
- Belongs to `tournaments` (via `tournament_id`) ON DELETE CASCADE
- Belongs to `tournament_teams` (via `home_team_id`) ON DELETE CASCADE
- Belongs to `tournament_teams` (via `away_team_id`) ON DELETE CASCADE
- Belongs to `tournament_teams` (via `winning_team_id`)
- Belongs to `players` (via `home_confirmed_by`)
- Belongs to `players` (via `away_confirmed_by`)

**Constraints:**
- Unique on `session_match_id`
- `status` CHECK: IN ('scheduled', 'in_progress', 'pending_confirmation', 'completed', 'cancelled')

**Triggers:**
- `trg_tournament_match_results_updated_at`: BEFORE UPDATE calls `set_updated_at()`
- `trg_update_team_points`: AFTER INSERT/UPDATE calls `update_tournament_team_points()`

### tournament_player_match_scores

Stores individual player scores within team-based tournament matches.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| session_match_id | uuid | NO | | Foreign key to tournament_session_matches.id |
| tournament_id | uuid | NO | | Foreign key to tournaments.id |
| player_id | uuid | NO | | Foreign key to players.id |
| tournament_player_id | uuid | YES | | Foreign key to tournament_players.id |
| team_id | uuid | YES | | Foreign key to tournament_teams.id |
| team_side | text | NO | | 'home' or 'away' |
| handicap_index | numeric(4,1) | YES | | Player's handicap index |
| adjusted_handicap | integer | YES | | After format adjustment |
| adjustment_percentage | numeric(4,2) | YES | | Multiplier used |
| course_handicap | integer | YES | | Final course handicap for selected tee |
| tee_id | uuid | YES | | Foreign key to tees.id |
| tee_name | text | YES | | Tee name snapshot |
| tee_slope | integer | YES | | Slope rating snapshot |
| tee_rating | numeric(4,1) | YES | | Course rating snapshot |
| gross_total | integer | YES | | Player's gross total |
| net_total | integer | YES | | Player's net total |
| points_earned | numeric(5,2) | YES | 0 | Points earned |
| created_at | timestamptz | NO | now() | Record creation timestamp |
| updated_at | timestamptz | NO | now() | Record update timestamp |

**Relationships:**
- Belongs to `tournament_session_matches` (via `session_match_id`) ON DELETE CASCADE
- Belongs to `tournaments` (via `tournament_id`) ON DELETE CASCADE
- Belongs to `players` (via `player_id`) ON DELETE CASCADE
- Belongs to `tournament_players` (via `tournament_player_id`) ON DELETE SET NULL
- Belongs to `tournament_teams` (via `team_id`) ON DELETE SET NULL
- Belongs to `tees` (via `tee_id`)

**Constraints:**
- Unique on `(session_match_id, player_id)`
- `team_side` CHECK: IN ('home', 'away')

**Triggers:**
- `trg_tournament_player_match_scores_updated_at`: BEFORE UPDATE calls `set_updated_at()`

---

## Shared Scoring & Points Tables

### tournament_hole_scores

Unified hole-by-hole score storage for both individual tournament rounds and Team Cup session matches. Every row belongs to either a `tournament_round_id` (individual) or a `session_match_id` (team cup) — at least one must be non-null.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| tournament_id | uuid | NO | | Foreign key to tournaments.id |
| tournament_round_id | uuid | YES | | Foreign key to tournament_rounds.id (individual rounds) |
| session_match_id | uuid | YES | | Foreign key to tournament_session_matches.id (team matches) |
| player_id | uuid | NO | | Foreign key to players.id |
| tournament_player_id | uuid | YES | | Foreign key to tournament_players.id |
| team_id | uuid | YES | | Foreign key to tournament_teams.id |
| team_side | text | YES | | 'home' or 'away' |
| hole_number | integer | NO | | Hole number (1-18) |
| gross_score | integer | YES | | Gross score for this hole (1-20) |
| net_score | integer | YES | | Net score for this hole |
| strokes_received | integer | YES | 0 | Handicap strokes received on this hole |
| is_team_score | boolean | YES | false | Whether this is a team-level score |
| created_at | timestamptz | NO | now() | Record creation timestamp |
| updated_at | timestamptz | NO | now() | Record update timestamp |

**Relationships:**
- Belongs to `tournaments` (via `tournament_id`) ON DELETE CASCADE
- Belongs to `tournament_rounds` (via `tournament_round_id`) ON DELETE CASCADE
- Belongs to `tournament_session_matches` (via `session_match_id`) ON DELETE CASCADE
- Belongs to `players` (via `player_id`) ON DELETE CASCADE
- Belongs to `tournament_players` (via `tournament_player_id`) ON DELETE SET NULL
- Belongs to `tournament_teams` (via `team_id`) ON DELETE SET NULL

**Constraints:**
- `tournament_hole_scores_context_check`: at least one of `tournament_round_id` or `session_match_id` must be non-null
- Unique on `(session_match_id, player_id, hole_number, is_team_score)`
- Unique index on `(tournament_round_id, player_id, hole_number)` WHERE `tournament_round_id IS NOT NULL`
- `hole_number` CHECK: between 1 and 18
- `gross_score` CHECK: between 1 and 20
- `team_side` CHECK: IN ('home', 'away')

**Indexes:**
- Partial index on `tournament_round_id` WHERE NOT NULL
- Partial index on `session_match_id` WHERE NOT NULL
- Index on `player_id`
- Index on `tournament_id`

**Triggers:**
- `trg_tournament_hole_scores_updated_at`: BEFORE UPDATE calls `set_updated_at()`

### tournament_player_points

Tracks points earned by individual players in tournament matches.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| tournament_id | uuid | NO | | Foreign key to tournaments.id |
| team_id | uuid | YES | | Foreign key to tournament_teams.id |
| player_id | uuid | NO | | Foreign key to players.id |
| tournament_session_id | uuid | YES | | Foreign key to tournament_sessions.id |
| session_match_id | uuid | YES | | Foreign key to tournament_session_matches.id |
| points_source | text | NO | 'team' | Source of the points |
| points | numeric(6,2) | NO | 0 | Points earned |
| metadata | jsonb | NO | '{}' | Additional metadata |
| created_at | timestamptz | NO | now() | Record creation timestamp |
| updated_at | timestamptz | NO | now() | Record update timestamp |

**Relationships:**
- Belongs to `tournaments` (via `tournament_id`) ON DELETE CASCADE
- Belongs to `players` (via `player_id`) ON DELETE CASCADE
- Belongs to `tournament_teams` (via `team_id`) ON DELETE SET NULL
- Belongs to `tournament_sessions` (via `tournament_session_id`) ON DELETE SET NULL
- Belongs to `tournament_session_matches` (via `session_match_id`) ON DELETE SET NULL

**Constraints:**
- Unique on `(tournament_id, player_id, session_match_id, points_source)`

### tournament_round_results

Pre-computed per-player per-round aggregates. Populated automatically by a trigger on `tournament_scores`. Used for handicap differential lookups and year-over-year tournament history.

**Tee Resolution (in trigger):**
1. Check `player_season_tee_preferences` for the player's preferred tee in the tournament's season
2. Match that tee name against `tees` for the tournament's `course_id`
3. Fall back to Blue tee on the course if no preference is set

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| tournament_id | uuid | NO | | Foreign key to tournaments.id |
| season_id | uuid | YES | | Foreign key to seasons.id (denormalized for fast queries) |
| round_id | uuid | NO | | Foreign key to tournament_rounds.id |
| player_id | uuid | NO | | Foreign key to players.id |
| tee_id | uuid | YES | | Foreign key to tees.id (tee used for this round) |
| tee_name | text | YES | | Tee name snapshot |
| tee_rating | numeric(4,1) | YES | | Course rating snapshot |
| tee_slope | integer | YES | | Slope rating snapshot |
| gross_total | integer | YES | | Sum of hole scores |
| net_total | integer | YES | | After handicap |
| holes_completed | integer | NO | 0 | Number of holes scored |
| differential | numeric(6,2) | YES | | Pre-computed 18h differential (null if < 18 holes or missing tee data) |
| created_at | timestamptz | NO | now() | Record creation timestamp |
| updated_at | timestamptz | NO | now() | Record update timestamp |

**Relationships:**
- Belongs to `tournaments` (via `tournament_id`) ON DELETE CASCADE
- Belongs to `seasons` (via `season_id`) ON DELETE CASCADE
- Belongs to `tournament_rounds` (via `round_id`) ON DELETE CASCADE
- Belongs to `players` (via `player_id`) ON DELETE CASCADE
- Belongs to `tees` (via `tee_id`) ON DELETE SET NULL

**Constraints:**
- Unique on `(round_id, player_id)`

**Indexes:**
- Composite index on `(player_id, season_id)` — primary lookup for handicap calc
- Index on `tournament_id`
- Index on `season_id`

**Triggers:**
- `trg_tournament_round_results_updated_at`: BEFORE UPDATE calls `set_updated_at()`
- Populated by `trg_tournament_scores_upsert_round_result` on `tournament_scores` (AFTER INSERT/UPDATE/DELETE)

### tournament_team_configs

Stores configuration specific to team-based (Team Cup) tournaments.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| tournament_id | uuid | NO | | Primary key, foreign key to tournaments.id |
| team_size | integer | NO | | Players per team (must be > 0) |
| total_teams | integer | NO | 2 | Number of teams (must be > 0) |
| roster_type | text | NO | 'fixed' | Roster type (fixed, rotating, etc.) |
| points_rule | jsonb | NO | '{}' | Points distribution rules |
| allow_substitutions | boolean | NO | false | Whether substitutions are allowed |
| notes | text | YES | | Additional notes |
| created_at | timestamptz | NO | now() | Record creation timestamp |
| updated_at | timestamptz | NO | now() | Record update timestamp |
| total_points_available | numeric(5,2) | YES | | Total points available in tournament |
| default_points_to_win | numeric(5,2) | YES | | Default points needed to win |
| defending_champion_advantage | numeric(5,2) | YES | 0 | Point advantage for defending champion |
| last_champion | text | YES | | Name of last year's champion |

**Relationships:**
- Belongs to `tournaments` (via `tournament_id`) ON DELETE CASCADE

**Constraints:**
- `team_size` CHECK: > 0
- `total_teams` CHECK: > 0

---

## Foreign Key References

| Table | Column | References Table | References Column |
|-------|--------|-----------------|-------------------|
| tournaments | season_id | seasons | id |
| tournaments | course_id | courses | id |
| tournaments | user_id | auth.users | id |
| tournament_teams | tournament_id | tournaments | id |
| tournament_players | tournament_id | tournaments | id |
| tournament_players | player_id | players | id |
| tournament_players | team_id | tournament_teams | id |
| tournament_rounds | tournament_id | tournaments | id |
| tournament_round_teams | round_id | tournament_rounds | id |
| tournament_round_teams | team_id | tournament_teams | id |
| tournament_scores | tournament_id | tournaments | id |
| tournament_scores | round_id | tournament_rounds | id |
| tournament_scores | player_id | players | id |
| tournament_scores | team_id | tournament_teams | id |
| tournament_individual_configs | tournament_id | tournaments | id |
| tournament_days | tournament_id | tournaments | id |
| tournament_days | course_id | courses | id |
| tournament_sessions | tournament_day_id | tournament_days | id |
| tournament_sessions | course_id | courses | id |
| tournament_session_matches | tournament_id | tournaments | id |
| tournament_session_matches | tournament_day_id | tournament_days | id |
| tournament_session_matches | tournament_session_id | tournament_sessions | id |
| tournament_session_matches | home_team_id | tournament_teams | id |
| tournament_session_matches | away_team_id | tournament_teams | id |
| tournament_session_matches | course_id | courses | id |
| tournament_match_results | session_match_id | tournament_session_matches | id |
| tournament_match_results | tournament_id | tournaments | id |
| tournament_match_results | home_team_id | tournament_teams | id |
| tournament_match_results | away_team_id | tournament_teams | id |
| tournament_match_results | winning_team_id | tournament_teams | id |
| tournament_match_results | home_confirmed_by | players | id |
| tournament_match_results | away_confirmed_by | players | id |
| tournament_player_match_scores | session_match_id | tournament_session_matches | id |
| tournament_player_match_scores | tournament_id | tournaments | id |
| tournament_player_match_scores | player_id | players | id |
| tournament_player_match_scores | tournament_player_id | tournament_players | id |
| tournament_player_match_scores | team_id | tournament_teams | id |
| tournament_player_match_scores | tee_id | tees | id |
| tournament_hole_scores | tournament_id | tournaments | id |
| tournament_hole_scores | tournament_round_id | tournament_rounds | id |
| tournament_hole_scores | session_match_id | tournament_session_matches | id |
| tournament_hole_scores | player_id | players | id |
| tournament_hole_scores | tournament_player_id | tournament_players | id |
| tournament_hole_scores | team_id | tournament_teams | id |
| tournament_player_points | tournament_id | tournaments | id |
| tournament_player_points | player_id | players | id |
| tournament_player_points | team_id | tournament_teams | id |
| tournament_player_points | tournament_session_id | tournament_sessions | id |
| tournament_player_points | session_match_id | tournament_session_matches | id |
| tournament_round_results | tournament_id | tournaments | id |
| tournament_round_results | season_id | seasons | id |
| tournament_round_results | round_id | tournament_rounds | id |
| tournament_round_results | player_id | players | id |
| tournament_round_results | tee_id | tees | id |
| tournament_team_configs | tournament_id | tournaments | id |
| tournament_signups | player_id | players | id |
| tournament_signups | tournament_id | tournaments | id |

---

## tournament_signups

Tracks player signups for upcoming tournaments, including payment status. Modeled after `season_signups`.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| player_id | uuid | NO | | Foreign key to players.id |
| tournament_id | uuid | NO | | Foreign key to tournaments.id |
| signed_up_at | timestamptz | NO | now() | When the player signed up |
| paid_in_full | boolean | NO | false | Whether entry fee is fully paid |
| amount_paid | numeric(8,2) | NO | 0 | Amount paid so far |
| payment_method | text | YES | | Payment method: 'cash', 'check', 'venmo', 'paypal', 'stripe' |
| notes | text | YES | | Admin notes |
| created_at | timestamptz | NO | now() | Record creation timestamp |
| updated_at | timestamptz | NO | now() | Record update timestamp |

**Relationships:**
- `player_id` references `players(id)` ON DELETE CASCADE
- `tournament_id` references `tournaments(id)` ON DELETE CASCADE

**Constraints:**
- `UNIQUE(player_id, tournament_id)`: One signup per player per tournament

**Indexes:**
- Primary key on `id`
- Index on `tournament_id` for listing all signups
- Index on `player_id` for player lookups

**Row Level Security:**
- Enabled
- SELECT: `anon`, `authenticated` (public roster)
- INSERT: `authenticated` users can insert their own signup (via player_auth_mappings)
- UPDATE/DELETE: `service_role` only (admin RPCs)

**RPCs:**
- `sign_up_for_tournament(p_tournament_id)`: Player self-service signup (idempotent, checks capacity/deadline)
- `get_tournament_signups(p_tournament_id)`: Returns all signups with player names (public)
- `get_player_tournament_signup(p_tournament_id)`: Check if current user is signed up
- `admin_update_tournament_signup_payment(p_signup_id, p_amount_paid, p_paid_in_full, p_payment_method)`: Admin payment tracking
- `admin_remove_tournament_signup(p_signup_id)`: Admin remove player from tournament
- `get_tournament_registration_status(p_tournament_id)`: Returns registration info (capacity, spots remaining, deadline)
- `admin_update_tournament(...)`: Admin-only tournament update (SECURITY DEFINER) with registration fields

## Tournament Playing Groups

Playing groups define which players tee off together for individual-format tournament rounds. Stored in `tournament_playing_groups` (header: tee time, starting hole, submitted flag) and `tournament_playing_group_players` (player assignments with denormalized `round_id` and `team_id`).

### Generation RPCs (admin only)

- `admin_generate_playing_groups_from_teams(p_tournament_id, p_round_id, p_overwrite, p_start_time, p_interval_minutes, p_teams_per_group)`: Creates groups by team. For `best_ball_2` with 2-person teams, `p_teams_per_group = 2` produces groups of 4.
- `admin_generate_playing_groups_individual(p_tournament_id, p_round_id, p_start_time, p_interval_minutes, p_group_size, p_overwrite)`: Packs active players into groups ordered by handicap index.
- `admin_generate_playing_groups_mixed_teams(p_tournament_id, p_round_id, p_start_time, p_interval_minutes, p_group_size, p_overwrite)`: Distributes players so no group contains more than one player from the same team. Creates enough groups to satisfy the constraint even if a team is large.
