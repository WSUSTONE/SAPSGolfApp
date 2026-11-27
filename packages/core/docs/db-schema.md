# SAPS Golf App Database Schema

This document serves as a reference for the database schema of the SAPS Golf App. It includes table definitions, relationships, and column details.

## Tables Overview

The database consists of the following main tables:

- **admins** - Stores admin user references
- **banner_messages** - Admin-managed banner messages for web and mobile apps
- **calendar_events** - Tracks calendar events synced to user devices
- **documents** - Metadata for official PDFs (Code of Conduct, Rules, Bylaws)
- **courses** - Golf course information, with optional OpenGolf ID and coordinates
- **course_greens** - Approved green positions, outlines, and tee points per hole for GPS distances
- **course_data** - Hole-by-hole information for courses
- **drafts** - Draft session information and status
- **draft_picks** - Draft pick records and player pool assignments
- **historical_scorecards** - Historical scorecard data for handicap calculations
- **matches** - Match information and scheduling
- **player_auth_mappings** - Maps historical player records to auth user accounts (NEW)
- **player_merge_audit** - Audit trail for player merge operations (NEW)
- **player_matches** - Player-specific match data including scores
- **notifications** - Push notifications sent to players
- **notification_preferences** - Per-player notification settings
- **players** - Player information
- **push_tokens** - FCM tokens for push notifications
- **scores** - Individual hole scores for players in matches
- **seasons** - Season information, including `scoring_version` (`classic` or `nine_and_nine`)
- **season_divisions** - 2027 "9 and 9" divisions per season
- **season_division_players** - Player assignments to a season's divisions (one per season)
- **player_round_entries** - One row per player per season week for "9 and 9" scoring: status, scores, points, weekly score
- **teams** - Team information
- **team_players** - Player assignments to teams
- **player_statistics_base** - Player performance statistics aggregated from completed matches
- **player_statistics** - Player performance statistics view (season-by-season data)
- **player_season_statistics** - Season-specific player statistics and rankings
- **player_index_history** - Historical handicap index values for players over time
- **tees** - Tee information for courses
- **tournaments** - Tournament information
- **tournament_teams** - Teams participating in tournaments
- **tournament_players** - Players participating in tournaments
- **tournament_rounds** - Rounds within tournaments
- **players_match_scores** - Individual hole scores for players in matches (including tournament rounds)
- **tournament_scores** - Aggregated scores and standings for players in tournament rounds
- **team_season_recap** - Snapshot of team results and standings for a season
- **player_season_recap** - Snapshot of player results and rankings for a season
- **player_season_tee_preferences** - Player tee preferences based on age eligibility
- **season_tee_mappings** - Maps position groups to tees per season and course
- **season_tee_age_overrides** - Configurable age-based tee overrides per season and course
- **website_feedback** - Stores site feedback submitted through the public widget

## Detailed Schema

### matches

Stores team vs team match information and scheduling. Each match represents a head-to-head competition between two teams.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | uuid_generate_v4() | Primary key |
| date | date | NO | | Date of the match |
| season_id | uuid | NO | | Foreign key to seasons.id |
| home_team_id | uuid | YES | | Foreign key to teams.id (home team); NULL for skipped/cancelled weeks |
| away_team_id | uuid | YES | | Foreign key to teams.id (away team); NULL for skipped/cancelled weeks |
| course | text | YES | | Legacy course name field; NULL for skipped/cancelled weeks |
| course_id | uuid | YES | | Foreign key to courses.id; NULL for skipped/cancelled weeks |
| status | text | NO | 'scheduled' | Match status (scheduled, in_progress, completed, cancelled) |
| week_number | integer | NO | | Week number in the season |
| is_playoff | boolean | NO | false | Whether this is a playoff match |
| notes | text | YES | | Additional notes about the match |
| home_team_score | numeric | YES | 0 | Total points scored by home team |
| away_team_score | numeric | YES | 0 | Total points scored by away team |
| created_at | timestamptz | YES | now() | When the record was created |
| updated_at | timestamptz | YES | now() | When the record was last updated |

**Relationships:**
- `season_id` references `seasons(id)` ON DELETE CASCADE
- `home_team_id` references `teams(id)` ON DELETE CASCADE
- `away_team_id` references `teams(id)` ON DELETE CASCADE
- `course_id` references `courses(id)` ON DELETE CASCADE

**Constraints:**
- `different_teams` CHECK: home_team_id <> away_team_id (only enforced when both are non-null; allows NULL for skipped week markers)

**Indexes:**
- Primary key on `id`
- Index on `is_playoff` for filtering playoff matches

**Triggers:**
- `update_player_matches_status_trigger` AFTER UPDATE OF status → calls `update_player_matches_status_on_match_update()`

### player_matches

Stores player-specific match data including scores, handicaps, and scorecard images. Each row represents one side of a head-to-head player matchup within a team match.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | uuid_generate_v4() | Primary key |
| match_id | uuid | NO | | Foreign key to matches.id |
| player_id | uuid | NO | | Foreign key to players.id |
| opponent_id | uuid | NO | | Foreign key to players.id |
| nine_played | text | NO | | Which nine was played (front, back) |
| tee_time | text | YES | | Scheduled tee time |
| position | integer | YES | | Player position within team |
| player_handicap | numeric | YES | | Player's 9-hole course handicap for this match |
| opponent_handicap | numeric | YES | | Opponent's 9-hole course handicap for this match |
| player_tee_id | uuid | YES | | Foreign key to tees.id (player's tee) |
| opponent_tee_id | uuid | YES | | Foreign key to tees.id (opponent's tee) |
| gross_score | integer | YES | | Player's gross score |
| net_score | integer | YES | | Player's net score |
| adjusted_gross_score | integer | YES | | Player's adjusted gross score (max score capped) |
| points | numeric | NO | 0 | Player's points earned |
| opponent_gross_score | integer | YES | | Opponent's gross score |
| opponent_net_score | integer | YES | | Opponent's net score |
| opponent_adjusted_gross_score | integer | YES | | Opponent's adjusted gross score |
| opponent_points | numeric | YES | | Opponent's points earned |
| player_absent | boolean | NO | false | Whether the player was absent for this match (opponent awarded 8 pts, player's scores not counted for handicap) |
| opponent_absent | boolean | NO | false | Whether the opponent was absent for this match (player awarded 8 pts, opponent's scores not counted for handicap) |
| player_confirmed | boolean | NO | false | Whether the player side has confirmed the scorecard |
| opponent_confirmed | boolean | NO | false | Whether the opponent side has confirmed the scorecard |
| player_confirmed_by | uuid | YES | | auth.users.id of the user who confirmed the player side (player or admin) |
| opponent_confirmed_by | uuid | YES | | auth.users.id of the user who confirmed the opponent side (opponent or admin) |
| player_confirmed_at | timestamptz | YES | | When the player side confirmed |
| opponent_confirmed_at | timestamptz | YES | | When the opponent side confirmed |
| status | text | YES | | Match status (inherits from parent match) |
| scorecard_image_url | text | YES | | URL to uploaded scorecard photo in Supabase Storage |
| created_at | timestamptz | YES | NOW() | When the record was created |
| updated_at | timestamptz | YES | NOW() | When the record was last updated |

**Relationships:**
- `match_id` references `matches(id)`
- `player_id` references `players(id)`
- `opponent_id` references `players(id)`
- `player_tee_id` references `tees(id)`
- `opponent_tee_id` references `tees(id)`

### player_matches_extended (view)

A read-only view that joins `player_matches` with `players`, `matches`, `courses`, `teams`, and related tables to expose a flat, fully-resolved row per player matchup. Used by the `get_player_match_by_id` RPC and the `player_matches_extended` Supabase query path.

**Key columns exposed (in addition to all `player_matches` columns):**

| Column | Source | Description |
|--------|--------|-------------|
| player_name | players | Player's full name |
| opponent_name | players | Opponent's full name |
| course_name | courses | Course name |
| team_name | teams | Player's team name |
| opponent_team_name | teams | Opponent's team name |
| date | matches | Match date |
| week_number | matches | Season week number |
| scorecard_image_url | player_matches | URL to uploaded scorecard photo in Supabase Storage |

**Notes:**
- `scorecard_image_url` was added to this view (2026-02-19) to ensure it is returned by `get_player_match_by_id`. The previous RPC used an explicit column list that omitted this field.
- Always query via the RPC or this view — do not query `player_matches` directly for display purposes.
- Runs with `security_invoker = on` (2026-11-26), so the caller's RLS on the underlying tables applies; logged-out callers get no rows.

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

**Row Level Security:**
- Enabled
- SELECT/INSERT/UPDATE: authenticated users who are involved in the match (based on `player_matches`) or admins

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
| created_at | timestamptz | YES | now() | When the record was created |
| updated_at | timestamptz | YES | now() | When the record was last updated |

**Relationships:**
- `tournament_id` references `tournaments(id)` ON DELETE CASCADE
- `round_id` references `tournament_rounds(id)` ON DELETE CASCADE
- `player_id` references `players(id)` ON DELETE CASCADE
- `team_id` references `tournament_teams(id)` ON DELETE SET NULL

**Constraints:**
- `hole_number` CHECK: between 1 and 18
- Unique constraint on `(round_id, player_id, hole_number)`

**Indexes:**
- Primary key on `id`

**Triggers:**
- `trigger_update_index_on_tournament_score`: AFTER INSERT/UPDATE calls `trg_update_index_on_tournament_score()`

### tournament_hole_scores

Unified hole-by-hole score storage for both individual tournament rounds and Team Cup session matches.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| tournament_id | uuid | NO | | Foreign key to tournaments.id |
| tournament_round_id | uuid | YES | | Foreign key to tournament_rounds.id (for individual rounds) |
| session_match_id | uuid | YES | | Foreign key to tournament_session_matches.id (for team matches) |
| player_id | uuid | NO | | Foreign key to players.id |
| tournament_player_id | uuid | YES | | Foreign key to tournament_players.id |
| team_id | uuid | YES | | Foreign key to tournament_teams.id |
| team_side | text | YES | | 'home' or 'away' for session matches |
| hole_number | integer | NO | | Hole number (1-18) |
| gross_score | integer | YES | | Gross score for the hole |
| net_score | integer | YES | | Net score (gross - strokes received) |
| strokes_received | integer | YES | 0 | Handicap strokes received on this hole |
| is_team_score | boolean | YES | false | True if this is a team score (scramble format) |
| created_at | timestamptz | NO | now() | When the record was created |
| updated_at | timestamptz | NO | now() | When the record was last updated |

**Constraints:**
- Either `tournament_round_id` OR `session_match_id` must be set
- Unique on `(tournament_round_id, player_id, hole_number)` for rounds
- Unique on `(session_match_id, player_id, hole_number, is_team_score)` for session matches

### tournament_match_results

Stores outcomes for Team Cup session matches (which team won, points awarded).

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| session_match_id | uuid | NO | | Foreign key to tournament_session_matches.id (unique) |
| tournament_id | uuid | NO | | Foreign key to tournaments.id |
| match_format | text | NO | | Format: scramble, best_ball, singles, foursomes |
| handicap_format | text | NO | | Handicap calc: individual, best_ball, scramble |
| home_team_id | uuid | NO | | Foreign key to tournament_teams.id |
| home_team_gross | integer | YES | | Home team total gross score |
| home_team_net | integer | YES | | Home team total net score |
| home_team_handicap | numeric(5,2) | YES | | Team handicap used (for scramble) |
| away_team_id | uuid | NO | | Foreign key to tournament_teams.id |
| away_team_gross | integer | YES | | Away team total gross score |
| away_team_net | integer | YES | | Away team total net score |
| away_team_handicap | numeric(5,2) | YES | | Team handicap used (for scramble) |
| winning_team_id | uuid | YES | | Winner (NULL if tie) |
| home_team_points | numeric(5,2) | NO | 0 | Points awarded to home team |
| away_team_points | numeric(5,2) | NO | 0 | Points awarded to away team |
| points_available | numeric(5,2) | NO | 1 | Total points available for this match |
| status | text | NO | 'pending' | pending, in_progress, completed, cancelled |
| completed_at | timestamptz | YES | | When match was completed |
| home_confirmed_at | timestamptz | YES | | When home team confirmed scorecard |
| home_confirmed_by | uuid | YES | | Player who confirmed for home team (FK to players.id) |
| away_confirmed_at | timestamptz | YES | | When away team confirmed scorecard |
| away_confirmed_by | uuid | YES | | Player who confirmed for away team (FK to players.id) |
| notes | text | YES | | Additional notes |
| metadata | jsonb | YES | '{}' | Format-specific details |
| created_at | timestamptz | NO | now() | When the record was created |
| updated_at | timestamptz | NO | now() | When the record was last updated |

### tournament_player_match_scores

Per-player score summaries for session matches with handicap snapshots.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| session_match_id | uuid | NO | | Foreign key to tournament_session_matches.id |
| tournament_id | uuid | NO | | Foreign key to tournaments.id |
| player_id | uuid | NO | | Foreign key to players.id |
| tournament_player_id | uuid | YES | | Foreign key to tournament_players.id |
| team_id | uuid | YES | | Foreign key to tournament_teams.id |
| team_side | text | NO | | 'home' or 'away' |
| handicap_index | numeric(4,1) | YES | | Player's handicap index at time of match |
| adjusted_handicap | integer | YES | | After format adjustment (85%, 35%/15%, etc.) |
| adjustment_percentage | numeric(4,2) | YES | | Multiplier used (1.0, 0.85, 0.35, 0.15) |
| course_handicap | integer | YES | | Final course handicap for selected tee |
| tee_id | uuid | YES | | Foreign key to tees.id |
| tee_name | text | YES | | Tee name snapshot |
| tee_slope | integer | YES | | Slope rating snapshot |
| tee_rating | numeric(4,1) | YES | | Course rating snapshot |
| gross_total | integer | YES | | Total gross score |
| net_total | integer | YES | | Total net score |
| points_earned | numeric(5,2) | YES | 0 | Individual points (for formats where applicable) |
| created_at | timestamptz | NO | now() | When the record was created |
| updated_at | timestamptz | NO | now() | When the record was last updated |

**Constraints:**
- Unique on `(session_match_id, player_id)`

### team_season_recap

Stores a season-end snapshot of team results to preserve history after detailed match data is archived.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| season_id | uuid | NO | | References `seasons(id)` |
| team_id | uuid | NO | | References `teams(id)` |
| team_name | text | NO | | Team name at time of finalization |
| division | text | YES | | Optional division name |
| roster | jsonb | NO | '[]' | Array of roster entries (player_id, name, position) |
| matches_played | int | NO | 0 | Weeks with non-zero team score |
| matches_won | int | NO | 0 | Matches won |
| total_points | numeric(8,2) | NO | 0 | Cumulative team points |
| first_half_points | numeric(8,2) | YES | | Points earned in first half of season |
| second_half_points | numeric(8,2) | YES | | Points earned in second half of season |
| first_half_matches_played | int | YES | | Matches played in first half of season |
| second_half_matches_played | int | YES | | Matches played in second half of season |
| points_for | numeric(8,2) | YES | | Points scored by team |
| points_against | numeric(8,2) | YES | | Points conceded |
| average_points | numeric(8,3) | YES | | Average points per match |
| final_rank | int | YES | | Final season rank |
| tiebreaker_info | text | YES | | Notes on tiebreakers used |
| notes | text | YES | | Additional notes |
| created_at | timestamptz | NO | now() | Created timestamp |
| updated_at | timestamptz | NO | now() | Updated timestamp |

**Relationships:**
- `season_id` → `seasons(id)` (ON DELETE CASCADE)
- `team_id` → `teams(id)` (ON DELETE CASCADE)

**Constraints:** Unique (season_id, team_id)

**Indexes:**
- Primary key on `id`
- `idx_team_season_recap_season_rank (season_id, final_rank)`

**Triggers:**
- `trg_team_season_recap_updated_at` BEFORE UPDATE → `public.set_updated_at()`

**RLS:**
- Enabled
- SELECT: `anon`, `authenticated`
- ALL: `service_role` via `write_team_season_recap_service`

### documents

Stores metadata for PDFs uploaded to the shared `documents` Storage bucket. Each entry represents one version of a Code of Conduct, Rules, or Bylaws file.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| storage_path | text | NO | | Full path of the object inside the `documents` bucket |
| doc_type | text | NO | | Enum of `code_of_conduct`, `rules`, `bylaws` |
| version | text | NO | | Human-readable version label (e.g., `2025.1`) |
| title | text | NO | | Friendly display title |
| uploaded_at | timestamptz | NO | now() | Timestamp record was inserted/updated |
| uploaded_by | uuid | YES | auth.uid() | References `auth.users.id` that performed the upload |

**Indexes:**
- Primary key on `id`
- `documents_type_uploaded_at_idx` on `(doc_type, uploaded_at DESC)` for fast "latest" lookups

**Constraints:**
- `doc_type` CHECK limits values to the supported document categories
- `documents_doc_type_version_key` UNIQUE(doc_type, version) so the RPC can upsert a specific version safely

**Row Level Security:**
- Enabled
- SELECT: `anon`, `authenticated`
- ALL write operations: admins

**Usage Notes:**
- Physical files live in the Supabase Storage `documents` bucket; `storage_path` stores the key.
- Upload workflow: store the PDF in Storage, then call the `upsert_document_metadata` RPC with metadata (type, version, title).

### website_feedback

Captures end-user feedback submitted from the public site along with optional contact info and anti-abuse metadata.

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid | NO | gen_random_uuid() | Primary key |
| created_at | timestamptz | NO | timezone('utc', now()) | Timestamp the entry was created |
| user_id | uuid | YES | | FK to `auth.users.id` when the submitter is signed in |
| email | text | YES | | Optional contact email |
| category | text | YES | | Optional tag such as `bug`, `idea`, `praise` |
| message | text | NO | | Required feedback body (5–2,000 chars enforced via CHECK) |
| user_agent | text | YES | | Browser user agent string for troubleshooting |
| ip_hash | text | YES | | SHA-256 hash of submitter IP (no raw IP storage) |
| metadata | jsonb | YES | '{}'::jsonb | Extra context such as page path or UI version |

**Indexes:**
- `idx_website_feedback_created_at` (BRIN) to scan by time.
- Partial btree indexes on `(ip_hash, created_at DESC)` and `(user_id, created_at DESC)` to accelerate rate limiting queries.

**Row Level Security:**
- Enabled by default.
- `website_feedback_select_admin`: allows authenticated users linked to `players` with `admin/super_admin` roles to read all rows.
- `website_feedback_insert_authenticated`: allows any authenticated user to insert. Public submissions should go through the `submit_feedback` function to enforce server-side limits.

### banner_messages

Admin-managed banner messages that display across web and mobile apps. Supports scheduling, auto-hide, and persistent dismissal.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| message | text | NO | | Banner message text |
| severity | text | NO | 'info' | Message severity: 'info', 'success', 'warning', 'error' |
| is_active | boolean | NO | true | Whether banner is currently active |
| start_date | timestamptz | YES | | Optional start date for scheduled banners |
| end_date | timestamptz | YES | | Optional end date for scheduled banners |
| storage_key | text | YES | | Unique key for persistent dismissal tracking |
| auto_hide_duration | integer | YES | | Milliseconds to auto-hide (null = no auto-hide) |
| created_by | uuid | YES | | FK to auth.users(id) - admin who created banner |
| created_at | timestamptz | NO | now() | When the record was created |
| updated_at | timestamptz | NO | now() | When the record was last updated |

**Relationships:**
- `created_by` references `auth.users(id)`

**Constraints:**
- `severity` CHECK: IN ('info', 'success', 'warning', 'error')
- `storage_key` UNIQUE

**Indexes:**
- Primary key on `id`
- Index on `(is_active, start_date, end_date)` for active banner queries

**Row Level Security:**
- Enabled
- SELECT: Anyone (including anonymous) can view active banners within date range
- INSERT/UPDATE/DELETE: Admins only

**Functions:**
- `get_active_banner()`: Returns currently active banner (if any)

**Triggers:**
- `trg_banner_messages_updated_at`: Updates `updated_at` on row changes

### push_tokens

Stores Firebase Cloud Messaging tokens for push notifications on mobile devices.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| player_id | uuid | NO | | Foreign key to players.id |
| token | text | NO | | FCM push token |
| platform | text | NO | | Device platform: 'ios', 'android', 'web' |
| device_name | text | YES | | Optional friendly device name |
| is_active | boolean | NO | true | Whether token is active |
| last_used_at | timestamptz | YES | now() | Last time token was used |
| created_at | timestamptz | NO | now() | When the record was created |
| updated_at | timestamptz | NO | now() | When the record was last updated |

**Relationships:**
- `player_id` references `players(id)` ON DELETE CASCADE

**Constraints:**
- `UNIQUE(player_id, token)`: One token per player per device

**Row Level Security:**
- Enabled
- SELECT/ALL: Players can only manage their own tokens

### notifications

Stores push notifications sent to players.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| player_id | uuid | YES | | Foreign key to players.id (NULL for broadcast) |
| type | notification_type | NO | 'system' | Type of notification |
| title | text | NO | | Notification title |
| body | text | NO | | Notification body text |
| data | jsonb | YES | '{}' | Additional payload data |
| priority | text | NO | 'normal' | Priority: 'low', 'normal', 'high' |
| scheduled_for | timestamptz | YES | | When to send (NULL = immediate) |
| sent_at | timestamptz | YES | | When notification was sent |
| read_at | timestamptz | YES | | When user read notification |
| dismissed_at | timestamptz | YES | | When user dismissed notification |
| created_by | uuid | YES | | Foreign key to auth.users(id) |
| created_at | timestamptz | NO | now() | When the record was created |

**Notification Types:**
- `match_reminder` - Upcoming match reminder
- `signup_reminder` - Season/tournament signup deadline
- `payment_reminder` - Payment due reminder
- `tee_time_change` - Tee time was changed
- `admin_message` - Message from admin
- `player_message` - Message from another player
- `score_posted` - Match scores were posted
- `schedule_change` - Match schedule changed
- `tournament_update` - Tournament-related update
- `system` - System notifications

**Row Level Security:**
- Enabled
- SELECT: Players see their own + broadcasts
- UPDATE: Players can update their own (mark read)
- ALL: Admins can manage all notifications

**Functions:**
- `get_unread_notification_count(p_player_id)`: Returns count of unread notifications
- `mark_notification_read(p_notification_id)`: Marks a notification as read
- `mark_all_notifications_read(p_player_id)`: Marks all notifications as read

### notification_preferences

Per-player notification settings.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| player_id | uuid | NO | | Foreign key to players.id (UNIQUE) |
| match_reminders | boolean | NO | true | Enable match reminders |
| match_reminder_hours | integer | NO | 24 | Hours before match to remind |
| signup_reminders | boolean | NO | true | Enable signup deadline reminders |
| payment_reminders | boolean | NO | true | Enable payment reminders |
| tee_time_changes | boolean | NO | true | Enable tee time change alerts |
| admin_messages | boolean | NO | true | Enable admin message alerts |
| player_messages | boolean | NO | true | Enable player message alerts |
| score_updates | boolean | NO | true | Enable score update alerts |
| schedule_changes | boolean | NO | true | Enable schedule change alerts |
| tournament_updates | boolean | NO | true | Enable tournament update alerts |
| quiet_hours_enabled | boolean | NO | false | Enable quiet hours |
| quiet_hours_start | time | YES | | Quiet hours start time |
| quiet_hours_end | time | YES | | Quiet hours end time |
| created_at | timestamptz | NO | now() | When the record was created |
| updated_at | timestamptz | NO | now() | When the record was last updated |

**Row Level Security:**
- Enabled
- ALL: Players can only manage their own preferences

**Functions:**
- `get_notification_preferences(p_player_id)`: Returns preferences (creates default if not exists)

### match_absence_notices

Advance absence notices: a player can declare ahead of time that they'll miss an upcoming match. This does **not** affect scoring — `player_matches.player_absent`/`opponent_absent` are still set at scoring time. A notice only notifies the opponent (push + in-app notification) and surfaces in the apps.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| player_match_id | uuid | NO | | Foreign key to player_matches.id (ON DELETE CASCADE) |
| player_id | uuid | NO | | The declaring player (FK players.id, ON DELETE CASCADE) |
| note | text | YES | | Optional note to the opponent |
| created_at | timestamptz | NO | now() | When the notice was declared/last updated |

**Constraints:**
- UNIQUE (player_match_id, player_id) — one notice per player per pairing

**Row Level Security:**
- Enabled
- SELECT: all authenticated users (opponents and admins need visibility)
- No INSERT/UPDATE/DELETE policies — all writes go through the RPCs below

**RPCs (SECURITY DEFINER, granted to authenticated):**
- `declare_match_absence(p_player_match_id, p_note DEFAULT NULL)` — Upserts the calling player's notice after verifying they're a participant and the match isn't completed. Notifies the other side via the `send-push-notification` edge function (`schedule_change` type, high priority).
- `cancel_match_absence(p_player_match_id)` — Deletes the calling player's notice and notifies the opponent that plans changed.

### calendar_events

Tracks calendar events synced to user devices for match/tournament reminders.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| player_id | uuid | NO | | Foreign key to players.id |
| match_id | uuid | YES | | Foreign key to matches.id |
| tournament_id | uuid | YES | | Foreign key to tournaments.id |
| event_type | text | NO | | Type: 'match', 'tournament', 'signup_deadline', 'payment_deadline', 'custom' |
| device_calendar_id | text | YES | | Native calendar ID on device |
| device_event_id | text | YES | | Native event ID on device |
| platform | text | NO | | Platform: 'ios', 'android' |
| title | text | NO | | Event title |
| start_time | timestamptz | NO | | Event start time |
| end_time | timestamptz | YES | | Event end time |
| location | text | YES | | Event location |
| last_synced_at | timestamptz | YES | now() | Last sync time |
| sync_hash | text | YES | | Hash for change detection |
| created_at | timestamptz | NO | now() | When the record was created |
| updated_at | timestamptz | NO | now() | When the record was last updated |

**Relationships:**
- `player_id` references `players(id)` ON DELETE CASCADE
- `match_id` references `matches(id)` ON DELETE CASCADE
- `tournament_id` references `tournaments(id)` ON DELETE CASCADE

**Constraints:**
- `UNIQUE(player_id, match_id, platform)`: One event per match per platform
- `UNIQUE(player_id, tournament_id, platform)`: One event per tournament per platform

**Row Level Security:**
- Enabled
- ALL: Players can only manage their own calendar events

### season_signups

Tracks player signups for upcoming seasons, including payment status.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| player_id | uuid | NO | | Foreign key to players.id |
| season_id | uuid | NO | | Foreign key to seasons.id |
| signed_up_at | timestamptz | NO | now() | When the player signed up |
| paid_in_full | boolean | NO | false | Whether dues are fully paid |
| amount_paid | numeric(8,2) | NO | 0 | Amount paid so far |
| created_at | timestamptz | NO | now() | When the record was created |
| updated_at | timestamptz | NO | now() | When the record was last updated |

**Relationships:**
- `player_id` references `players(id)` ON DELETE CASCADE
- `season_id` references `seasons(id)` ON DELETE CASCADE

**Constraints:**
- `UNIQUE(player_id, season_id)`: One signup per player per season

**Indexes:**
- Primary key on `id`
- Index on `season_id` for listing all signups
- Index on `player_id` for player lookups

**Row Level Security:**
- Enabled
- SELECT: `anon`, `authenticated` (public roster)
- INSERT: `authenticated` users can insert their own signup
- ALL: `service_role` for admin payment updates

**RPCs:**
- `sign_up_for_season(p_season_id)`: Allows logged-in player to sign up (idempotent)
- `get_season_signups(p_season_id)`: Returns all signups with player names (public)
- `get_player_season_signup(p_season_id)`: Check if current user is signed up
- `update_season_signup_payment(p_signup_id, p_amount_paid, p_paid_in_full)`: Admin-only payment update

### season_tee_mappings

Maps position groups to tees per season and course. Determines which tee a player uses based on their team position.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| season_id | uuid | NO | | Foreign key to seasons.id |
| course_id | uuid | NO | | Foreign key to courses.id |
| position_group | integer | NO | | Position group (1=positions 1-3, 2=positions 4-6, 3=seniors/forward) |
| tee_id | uuid | NO | | Foreign key to tees.id |
| created_at | timestamptz | YES | now() | When the record was created |
| updated_at | timestamptz | YES | now() | When the record was last updated |

**Relationships:**
- `season_id` references `seasons(id)` ON DELETE CASCADE
- `course_id` references `courses(id)` ON DELETE CASCADE
- `tee_id` references `tees(id)` ON DELETE CASCADE

**Constraints:**
- `position_group` CHECK: IN (1, 2, 3)
- `season_tee_mappings_unique_group` UNIQUE(season_id, course_id, position_group)

**Indexes:**
- Primary key on `id`

**Row Level Security:**
- Enabled
- SELECT: authenticated users
- ALL: service_role / admins

**RPCs:**
- `get_season_tee_mappings(p_season_id)`: Returns all tee mappings for a season
- `admin_upsert_season_tee_mapping(p_season_id, p_course_id, p_position_group, p_tee_id)`: Upsert a mapping
- `admin_delete_season_tee_mapping(p_season_id, p_course_id, p_position_group)`: Delete a mapping

### season_tee_age_overrides

Configurable age-based tee overrides per season and course. Replaces the legacy hard-coded age 60→White, 70→Yellow logic with admin-configurable rows.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| season_id | uuid | NO | | Foreign key to seasons.id |
| course_id | uuid | NO | | Foreign key to courses.id |
| tee_id | uuid | NO | | Foreign key to tees.id |
| min_age | integer | NO | | Minimum age to qualify for this tee |
| priority | integer | NO | 0 | Higher = preferred when multiple thresholds match |
| created_at | timestamptz | NO | now() | When the record was created |
| updated_at | timestamptz | NO | now() | When the record was last updated |

**Relationships:**
- `season_id` references `seasons(id)` ON DELETE CASCADE
- `course_id` references `courses(id)` ON DELETE CASCADE
- `tee_id` references `tees(id)` ON DELETE CASCADE

**Constraints:**
- `min_age` CHECK: > 0
- `UNIQUE(season_id, course_id, min_age)`: One override per age threshold per season/course

**Indexes:**
- Primary key on `id`
- `idx_season_tee_age_overrides_lookup` on `(season_id, course_id, min_age)`

**Row Level Security:**
- Enabled
- SELECT: authenticated users
- ALL: service_role

**RPCs:**
- `get_season_tee_age_overrides(p_season_id)`: Returns all age overrides for a season
- `admin_upsert_season_tee_age_override(p_season_id, p_course_id, p_tee_id, p_min_age, p_priority)`: Upsert an override
- `admin_delete_season_tee_age_override(p_season_id, p_course_id, p_min_age)`: Delete an override

### player_season_tee_preferences

Stores player tee preferences for each season. Players eligible by age can opt into an age-adjusted tee that resolves through season tee mappings (position group 3: senior/forward).

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| player_id | uuid | NO | | Foreign key to players.id |
| season_id | uuid | NO | | Foreign key to seasons.id |
| preferred_tee_id | uuid | YES | | Foreign key to tees.id — authoritative tee preference |
| preferred_tee_name | text | YES | | Legacy tee name (being phased out) |
| use_age_adjusted_tee | boolean | NO | false | Whether to use age-based tee vs position-based |
| is_locked | boolean | NO | false | Locked after season starts (admin-only changes) |
| created_at | timestamptz | YES | now() | When the record was created |
| updated_at | timestamptz | YES | now() | When the record was last updated |

**Relationships:**
- `player_id` references `players(id)` ON DELETE CASCADE
- `season_id` references `seasons(id)` ON DELETE CASCADE
- `preferred_tee_id` references `tees(id)`

**Constraints:**
- `UNIQUE(player_id, season_id)`: One preference per player per season

**Indexes:**
- Primary key on `id`
- Index on `(player_id, season_id)` for lookups
- Index on `season_id` for season-wide operations

**Tee Assignment Flow:**
1. Default tee comes from `season_tee_mappings` based on player's position group (1-3 vs 4-6)
2. If `use_age_adjusted_tee = true` and player is **60+**, tee resolution uses season `position_group = 2` (forward) mapping for handicap/tee assignment
3. If `use_age_adjusted_tee = true` and player is **70+**, tee resolution can use player-selected `preferred_tee_id` (must be a season group-3 tee for that course), then falls back to season `position_group = 3` (senior), then group 2
4. Player age eligibility is enforced when preferences are saved (60+ to enable age-adjusted; 70+ to select explicit senior tee unless admin override)
5. Preference is locked when season starts; only admins can change after lock

**RPCs:**
- `get_player_tee_eligibility_info(p_player_id, p_season_id)`: Returns age, eligible overrides, current preference
- `update_player_tee_preference(p_player_id, p_season_id, p_preferred_tee_id, p_use_age_adjusted_tee, p_admin_override)`: Upsert preference
- `get_player_tee_for_match(p_player_id, p_season_id, p_course_id, p_position)`: Returns resolved tee_id for a match

**Row Level Security:**
- Enabled
- SELECT/INSERT/UPDATE: player (self) or admins

### player_season_recap

Stores a season-end snapshot of player results, rankings, and last-20 details.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| season_id | uuid | NO | | References `seasons(id)` |
| player_id | uuid | NO | | References `players(id)` |
| player_name | text | NO | | Player name at time of finalization |
| team_id | uuid | YES | | References `teams(id)` (ON DELETE SET NULL) |
| team_name | text | YES | | Team name at time of finalization |
| position | int | YES | | Team lineup position |
| matches_played | int | NO | 0 | Matches played |
| wins | int | NO | 0 | Wins |
| losses | int | NO | 0 | Losses |
| ties | int | NO | 0 | Ties |
| total_points | numeric(8,2) | NO | 0 | Total points |
| first_half_points | numeric(8,2) | YES | | Points earned in first half of season |
| second_half_points | numeric(8,2) | YES | | Points earned in second half of season |
| first_half_matches_played | int | YES | | Matches played in first half of season |
| second_half_matches_played | int | YES | | Matches played in second half of season |
| points_per_match | numeric(8,3) | YES | | Points per match |
| starting_index | numeric(5,2) | YES | | Player index at season start, computed by `finalize_season_recap` via the `_as_of` chain (falls back to `players.manual_starting_index`) |
| ending_index | numeric(5,2) | YES | | Player index at finalization |
| index_performance_ratio | numeric(6,4) | YES | | (starting_index + C) / (ending_index + C) using `seasons.index_performance_constant`. >1 means the index dropped (improved) over the season. Used for draft input. Set by `finalize_season_recap`. |
| final_rank_overall | int | YES | | Final overall rank |
| final_rank_by_position | int | YES | | Final rank within position |
| low_gross | int | YES | | Best gross |
| low_net | int | YES | | Best net |
| avg_gross | numeric(6,3) | YES | | Average gross |
| avg_net | numeric(6,3) | YES | | Average net |
| high_points_in_match | numeric(6,3) | YES | | Highest points in a single match |
| last20 | jsonb | YES | | Recent 20 rounds snapshot (date, gross, net, points) |
| best_differentials | jsonb | YES | | Optional differential details |
| forfeits | int | NO | 0 | Number of matches where player was marked absent (forfeit) |
| tournament_rounds_played | int | NO | 0 | Number of tournament rounds with a computed differential in this season |
| tournament_avg_gross | numeric(6,3) | YES | | Average gross score across tournament rounds in this season |
| tournament_low_gross | int | YES | | Lowest gross score from tournament rounds in this season |
| tournament_avg_net | numeric(6,3) | YES | | Average net score across tournament rounds in this season |
| tournament_low_net | int | YES | | Lowest net score from tournament rounds in this season |
| tournament_best_diff | numeric(6,2) | YES | | Best (lowest) differential from tournament rounds in this season |
| tournament_index | numeric(5,2) | YES | | Tournament-only index computed by `compute_player_tournament_index` for this season |
| last_tournament_scores | jsonb | YES | | JSON array of recent tournament rounds (last 3 seasons) with date, name, gross, net, diff |
| notes | text | YES | | Additional notes |
| created_at | timestamptz | NO | now() | Created timestamp |
| updated_at | timestamptz | NO | now() | Updated timestamp |

**Relationships:**
- `season_id` → `seasons(id)` (ON DELETE CASCADE)
- `player_id` → `players(id)` (ON DELETE CASCADE)
- `team_id` → `teams(id)` (ON DELETE SET NULL)

**Constraints:** Unique (season_id, player_id)

**Indexes:**
- Primary key on `id`
- `idx_player_season_recap_season_rank (season_id, final_rank_overall)`
- `idx_player_season_recap_pos_rank (season_id, position, final_rank_by_position)`

**Triggers:**
- `trg_player_season_recap_updated_at` BEFORE UPDATE → `public.set_updated_at()`

**RLS:**
- Enabled
- SELECT: `anon`, `authenticated`
- ALL: `service_role` via `write_player_season_recap_service`

### season_divisions

Divisions for "9 and 9" seasons (spec: `docs/rules/saps-2027-nine-and-nine.md`). Six per season by default (`leagues.config.scoring.divisionCount`).

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| season_id | uuid | NO | | Foreign key to seasons.id |
| division_number | integer | NO | | 1–20, unique per season |
| name | text | YES | | Optional display name |
| created_at / updated_at | timestamptz | NO | now() | Timestamps |

### season_division_players

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| division_id | uuid | NO | | Division (with season_id, references season_divisions) |
| season_id | uuid | NO | | Season; one division per player per season |
| player_id | uuid | NO | | Foreign key to players.id |
| created_at | timestamptz | NO | now() | When assigned |

### player_round_entries

One row per player per season week for "9 and 9" scoring, including forfeits and solo rounds. Points and the weekly score are written by the week finalize step.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| season_id, week_number, player_id | | NO | | Unique together |
| division_id | uuid | YES | | Player's division that week |
| match_id, player_match_id | uuid | YES | | Linked match rows, when the player had an opponent |
| opponent_id | uuid | YES | | Opponent; must be null for solo rounds |
| status | text | NO | | `played`, `solo`, or `forfeit` |
| played_on | date | YES | | Round date |
| tee_id | uuid | YES | | Tee played |
| gross_score, net_score, handicap_used | | YES | | Null for forfeits |
| match_points | numeric | YES | | Game 1 points |
| division_place, division_points | | YES | | Game 2 place and points |
| weekly_score | numeric | YES | | Game 1 + Game 2 |
| finalized_at | timestamptz | YES | | When the week was finalized |

**Policies (all three tables):** authenticated users read all rows; admins (`is_app_admin()`) insert, update, delete.

### course_greens

One row per hole for a course: the green's center, its outline, and the tee point used to orient the hole map. Rows come from an OpenStreetMap import in the web admin and stay `pending` until an admin approves them. Only approved rows are readable by players.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| course_id | uuid | NO | | Foreign key to courses.id; part of the primary key |
| hole_number | integer | NO | | Hole number, 1-99; part of the primary key |
| par | integer | YES | | Par for the hole from OpenStreetMap |
| green_lat | double precision | NO | | Green center latitude |
| green_lng | double precision | NO | | Green center longitude |
| green_outline | jsonb | YES | | Green outline as a list of `{lat, lng}` points |
| tee_lat | double precision | YES | | Tee point latitude (start of the OpenStreetMap hole line; one point per hole) |
| tee_lng | double precision | YES | | Tee point longitude |
| gap_meters | integer | YES | | Distance from the hole line's end to the green, in meters |
| source | text | NO | 'openstreetmap' | Where the row came from |
| source_green_id | bigint | YES | | OpenStreetMap way ID of the green |
| status | text | NO | 'pending' | `pending` or `approved` (checked) |
| imported_at | timestamptz | NO | now() | When the row was imported |

**Relationships:**
- `course_id` references `courses(id)` ON DELETE CASCADE

**Policies:**
- Authenticated users can read rows where `status = 'approved'`; admins can read all rows.
- Admins can insert, update, and delete rows (`is_app_admin()`).

**Indexes:** primary key on `(course_id, hole_number)`.

## Access Control (anon vs authenticated)

Set by `20261126190000_db_security_advisors.sql`:

- **Functions:** `anon` and `PUBLIC` have no `EXECUTE` on `public` functions except the logged-out allowlist:
  `check_email_auth_status`, `check_auth_email_exists`, `create_player_for_signup`, `link_player_to_auth`,
  `get_active_banner`, `get_latest_document`, and the RLS helpers `is_admin`, `is_app_admin`, `is_auth_admin`,
  `current_player_id`. `authenticated` and `service_role` can execute every function. Default privileges for new
  functions created by `postgres` follow the same rule, so a new RPC a logged-out page needs must add
  `GRANT EXECUTE ... TO anon` explicitly.
- **search_path:** every `public` function has a fixed `search_path` (`public, extensions` unless it set its own).
  New functions should include `SET search_path = public, extensions` (or narrower).
- **Views:** all `public` views use `security_invoker = on`. `simplified_leaderboard_view` (materialized) is not readable by `anon`.
- **RLS:** `tees` (read: `anon`, `authenticated`; write: `is_app_admin()`) and `season_tee_mappings`
  (read: `authenticated`; write: `is_app_admin()`) have RLS enabled.

## Database Functions and RPCs

### sync_nine_and_nine_week

`sync_nine_and_nine_week(p_season_id uuid, p_week_number integer) returns integer` — admin only, `nine_and_nine` seasons only. Creates the season's divisions (1..`scoring.divisionCount`) if missing, then upserts one `player_round_entries` row per player from that week's regular-season `player_matches` (both sides):
- Division = the match row's `position`.
- Status: `forfeit` if the player was absent, `solo` if the opponent was absent, else `played`.
- Gross, net, handicap, and tee from the match row (absent players' 0 scores become null); Game 1 `match_points` = the row's `points` for played matches.
- Clears division points, weekly score, and `finalized_at`, so a re-synced week is finalized again. Returns the number of entries written.

### finalize_nine_and_nine_week

`finalize_nine_and_nine_week(p_season_id uuid, p_week_number integer) returns integer` — admin only (`is_app_admin()`), and only for seasons with `scoring_version = 'nine_and_nine'`. For one week of `player_round_entries`:
- Game 1: forfeits get 0; solo rounds and players whose opponent forfeited get `scoring.noShowMatchPoints` (5). Played matches keep the `match_points` written by the scoring flow.
- Refuses to run if any entry lacks a division, any non-forfeit entry lacks a net score, or any entry lacks match points (the error names the players).
- Game 2: ranks each division by net; tied players share the points of the places they occupy (`nine_and_nine_place_points`). Forfeits get 0 and no place.
- Sets `weekly_score = match_points + division_points` and `finalized_at`. Idempotent. Returns the number of entries finalized.

### get_player_last_20_gross / get_player_last_20_gross_as_of

The match index pool: a player's last 20 gross rounds (match rows plus historical scorecards). A match row counts when the player played. When the season's `handicap_count_solo_rounds` is false (the default), the other player must also have played; when true, a solo round (other player absent) counts too. Set in Handicap Management.

### nine_and_nine_team_week_totals (view)

Per season, week, and team: the sum of the best `scoring.teamBestN` (4) finalized weekly scores among the team's players.


### is_app_admin

`is_app_admin()` returns true when the calling auth user is linked to a player in `admins`, through `player_auth_mappings`. The course and course_greens policies use it. It is `SECURITY DEFINER` and granted to `authenticated`.


The following functions and RPC calls are available in the database for optimized data access:

### create_season

Creates a new season with proper RLS permissions. Uses SECURITY DEFINER to bypass RLS policies.

```sql
CREATE OR REPLACE FUNCTION public.create_season(
  p_name TEXT,
  p_start_date DATE,
  p_end_date DATE,
  p_is_active BOOLEAN DEFAULT FALSE,
  p_description TEXT DEFAULT NULL,
  p_season_type TEXT DEFAULT 'team_based'
)
RETURNS public.seasons
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_season public.seasons;
BEGIN
  -- Validate season_type
  IF p_season_type NOT IN ('team_based', 'individual', 'tournament') THEN
    RAISE EXCEPTION 'Invalid season_type: %. Must be one of: team_based, individual, tournament', p_season_type;
  END IF;

  -- If this season will be active, deactivate all other seasons
  IF p_is_active THEN
    UPDATE public.seasons
    SET is_active = FALSE
    WHERE is_active = TRUE;
  END IF;

  -- Create the new season
  INSERT INTO public.seasons (
    name,
    start_date,
    end_date,
    is_active,
    description,
    season_type
  )
  VALUES (
    p_name,
    p_start_date,
    p_end_date,
    p_is_active,
    p_description,
    p_season_type
  )
  RETURNING * INTO v_season;

  RETURN v_season;
EXCEPTION
  WHEN OTHERS THEN
    RAISE;
END;
$$;
```

**Parameters:**
- `p_name` (text): Name of the season
- `p_start_date` (date): Start date of the season
- `p_end_date` (date): End date of the season
- `p_is_active` (boolean, default false): Whether this season is active
- `p_description` (text, default null): Optional description

**Returns:** The newly created season record

**Notes:**
- This function uses SECURITY DEFINER to bypass RLS policies
- If the season is set as active, it will automatically deactivate all other seasons
- Season type validation ensures only valid types are accepted

### create_tournament

Creates a tournament record with centralized validation for season existence, dates, scoring type, and advanced Team Cup metadata. Implemented as a SECURITY DEFINER RPC so admin tools can safely call it without bypassing RLS manually.

```sql
CREATE OR REPLACE FUNCTION public.create_tournament(
  p_name text,
  p_season_id uuid,
  p_start_date date,
  p_end_date date,
  p_scoring_type text,
  p_status text DEFAULT 'scheduled',
  p_description text DEFAULT NULL,
  p_team_size integer DEFAULT NULL,
  p_course_id uuid DEFAULT NULL,
  p_is_registration_open boolean DEFAULT false,
  p_max_participants integer DEFAULT NULL,
  p_entry_fee integer DEFAULT NULL,
  p_registration_deadline date DEFAULT NULL,
  p_format_category public.tournament_format_category DEFAULT 'individual',
  p_format_subtype public.tournament_format_subtype DEFAULT 'stroke_play'
)
RETURNS public.tournaments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_requires_team boolean;
  v_team_size integer := p_team_size;
  v_status text := COALESCE(p_status, 'scheduled');
  v_new public.tournaments%ROWTYPE;
BEGIN
  -- validation omitted for brevity (see source file)
  INSERT INTO public.tournaments (...)
  VALUES (...)
  RETURNING * INTO v_new;
  RETURN v_new;
END;
$$;
```

**Key behaviors:**
- Verifies required foreign keys exist (`seasons`, optional `courses`).
- Enforces start/end dates plus `status`, `scoring_type`, and format enum values.
- Automatically nulls `team_size` for individual formats and enforces 2 or 4 players where the scoring type requires a roster.
- Stores the new `format_category`/`format_subtype` values so the UI can branch into the correct wizard flow.
- Returns the inserted row so callers can display full tournament details immediately.

**Usage:**
```sql
SELECT create_tournament(
  p_name => 'Team Cup 2026',
  p_season_id => '00000000-0000-0000-0000-000000000000',
  p_start_date => '2026-06-01',
  p_end_date => '2026-06-04',
  p_scoring_type => 'match_play',
  p_format_category => 'team',
  p_format_subtype => 'team_cup_play'
);
```

**Permissions:**
```sql
GRANT EXECUTE ON FUNCTION public.create_tournament(
  text, uuid, date, date, text,
  text, text, integer, uuid, boolean, integer, integer, date,
  public.tournament_format_category, public.tournament_format_subtype
) TO authenticated;
```

Callers should continue to use the shared `TournamentService` / `AdminService` wrappers so validation errors can be surfaced consistently in the UI.

### Tournament format classification

To support both individual stroke events and advanced team formats (like Team Cup Play), the `tournaments` table now includes:

| Column | Type | Description |
| --- | --- | --- |
| `format_category` | enum (`individual`, `team`) | High-level grouping used by admins to choose the correct wizard flow. Defaults to `individual`. |
| `format_subtype` | enum (`stroke_play`, `match_play`, `scramble`, `team_cup_play`, …) | More granular option that drives downstream config requirements. Defaults to `stroke_play`. |

Existing tournaments inherit `individual`/`stroke_play` automatically. New formats should select `team` with `team_cup_play` (our Ryder-Cup style option) or another appropriate subtype.

### Match Format Handicap Calculations

The following match formats are supported with their respective handicap adjustments:

| Format | Players | Handicap Calculation | Notes |
| --- | --- | --- | --- |
| `individual` | 1 | 100% of player's index | Standard stroke play |
| `singles` | 1 | 100% of player's index | Head-to-head match play |
| `best_ball` | 2 | 85% of each player's index | Best net score of the two counts |
| `fourball` | 2 | 85% of each player's index | Same as best_ball |
| `scramble` | 2 | 35% low + 15% high = team handicap | Team plays one ball from best shot |
| `shamble` | 2 | 75% of each player's index | Shared drive, then individual play, best net counts |
| `foursomes` | 2 | 50% of combined team index | Alternate shot format |

**Shamble Format Details:**
- Both players tee off, team selects best drive
- From the chosen drive location, each player plays their own ball to the hole
- Best net score of the two players counts for the team
- Drive selection is tracked per hole for statistics/verification

### tournament_team_configs

Stores per-tournament settings that only apply when `format_category = 'team'`.

| Column | Type | Notes |
| --- | --- | --- |
| `tournament_id` | uuid PK/FK | References `tournaments.id`. |
| `team_size` | integer | Number of players per side (e.g., 2 for fourball pairings, 12 for Team Cup rosters). |
| `total_teams` | integer | Usually 2 for Team Cup Play but left flexible. |
| `roster_type` | text | e.g., `fixed`, `rolling`, `substitution_allowed`. |
| `points_rule` | jsonb | Structured description of how points are awarded per match/session. |
| `allow_substitutions` | boolean | Enables alternate players between sessions. |
| `notes` | text | Optional description for admins. |
| `total_points_available` | numeric(5,2) | Total points available across all matches (e.g., 28). |
| `default_points_to_win` | numeric(5,2) | Points needed to win for challenger (e.g., 15). |
| `defending_champion_advantage` | numeric(5,2) | Points fewer needed by defending champion (e.g., 1 = needs 14). |
| `last_champion` | text | Name of last year's champion team (for reference). |
| `created_at/updated_at` | timestamptz | Audit timestamps maintained automatically. |

**Row Level Security:**
- Enabled
- SELECT: `authenticated`
- INSERT/UPDATE/DELETE: admins

### tournament_individual_configs

Analogous settings for events where `format_category = 'individual'` (flight rules, tee intervals, cut lines, etc.). The base structure mirrors the team table but focuses on individual-only options so we can extend both paths independently.

| Column | Type | Notes |
| --- | --- | --- |
| `tournament_id` | uuid PK/FK | References `tournaments.id`. |
| `tee_time_interval_minutes` | integer | Helpful for scheduling stroke events. |
| `cut_line` | integer | Optional round after which the field is reduced. |
| `handicap_adjustment_rule` | text | e.g., `full`, `80_percent`, etc. |
| `notes` | text | Misc admin guidance. |
| `created_at/updated_at` | timestamptz | Audit timestamps maintained automatically. |

### tournament_days

Defines each calendar day of a multi-day event and serves as the parent for intra-day sessions.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid PK |
| `tournament_id` | uuid FK | References `tournaments.id`. |
| `day_number` | integer | 1-based day sequence. |
| `date` | date | Optional if days are contiguous; stored for clarity. |
| `sessions_count` | smallint | Convenience count for UI summaries. |
| `created_at/updated_at` | timestamptz | Audit timestamps maintained automatically. |

### tournament_sessions

Holds the “morning fourball / afternoon foursomes / singles” breakdown for Team Cup Play and similar formats.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid PK |
| `tournament_day_id` | uuid FK | References `tournament_days.id`. |
| `session_number` | integer | Order within the day (1 = morning, 2 = afternoon, etc.). |
| `name` | text | Display label (e.g., “Day 1 Morning – Fourball”). |
| `match_format` | text | Reuses scoring enum terms (`fourball`, `foursomes`, `singles`, `scramble`, `best_ball`, `shamble`, etc.). |
| `course_id` | uuid FK | Optional override if a session plays a different course than the day default. |
| `is_team_format` | boolean | Indicates whether matches are team-vs-team vs individual head-to-head. |
| `max_matches` | integer | Session capacity. |
| `points_per_match` | numeric | Typically 1 for Cup-style events. |
| `created_at/updated_at` | timestamptz | Audit timestamps maintained automatically. |

These tables give us the structure needed for a future wizard to capture multi-day, multi-session Team Cup Play events without overloading the base `tournaments` table.

### tournament_session_matches

Stores the generated pairings for each session in a Team Cup event (e.g., which Team A duo faces which Team B duo).

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid PK |
| `tournament_id` | uuid FK | References `tournaments.id` for quick aggregation. |
| `tournament_day_id` | uuid FK | Links back to the day container. |
| `tournament_session_id` | uuid FK | The session this matchup belongs to. |
| `sequence_number` | integer | Ordering within a session; unique per session. |
| `home_team_id` / `away_team_id` | uuid FK | References `tournament_teams.id` (capturing Cup-specific rosters). |
| `match_format` | text | Copy of the session format for quick filtering (`fourball`, `scramble`, etc.). |
| `course_id` | uuid FK | Optional override if this matchup uses a unique course. |
| `tee_time` | time | Scheduled tee time for this match (e.g., 08:30). |
| `points_per_match` | numeric | Allows custom point weights per matchup. |
| `metadata` | jsonb | Structured payload for per-player tee/handicap details (see below). |
| `created_at/updated_at` | timestamptz | Audit timestamps. |

**Metadata payload:**

```
{
  "home_team_id": "<uuid>",
  "away_team_id": "<uuid>",
  "home_players": [
    {
      "tournament_player_id": "<uuid>",
      "player_id": "<uuid>",
      "name": "Player Name",
      "tee_id": "<uuid>",
      "tee_name": "Blue",
      "tee_slope": 132,
      "tee_rating": 71.4,
      "handicap": 5
    }
  ],
  "away_players": [ … same shape as home_players … ]
}
```

Each player entry mirrors what the session-match dialog collects: the tournament roster ID, the underlying `players.id`, the selected tee (with slope/rating snapshot), and the computed course handicap used for match scoring. The arrays are ordered according to the session format (e.g., Player 1/2 for fourball) so the UI can deserialize them directly.

Helper RPC `insert_tournament_session_match` inserts a row with SECURITY DEFINER so admin tooling can bypass RLS while generating pairings, and updates use a standard authenticated `UPDATE` on `tournament_session_matches`.

### tournament_player_points

Tracks cumulative points for each player within a tournament, broken down by session and whether the points came from a team result or an individual game.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid PK |
| `tournament_id` | uuid FK | References `tournaments.id`. |
| `team_id` | uuid FK nullable | Player’s team (if applicable). References `tournament_teams.id` (not `teams`). |
| `player_id` | uuid FK | References `players.id`. |
| `tournament_session_id` | uuid FK nullable | Session in which the points were earned. |
| `session_match_id` | uuid FK nullable | Specific matchup entry if available. |
| `points_source` | text | `team`, `individual`, etc., so we can report both aggregates. |
| `points` | numeric | Running total; conflicts upsert to accumulate. |
| `metadata` | jsonb | Extra detail (e.g., hole-by-hole results). |
| `created_at/updated_at` | timestamptz | Audit timestamps. |

RPC `upsert_tournament_player_points` encapsulates the conflict/accumulation logic and is exposed as SECURITY DEFINER.

### upsert_tournament_team_config

Idempotently inserts or updates the team-specific configuration for a tournament. Used immediately after `create_tournament` when the admin selects a team format and later when they adjust roster settings.

```sql
CREATE OR REPLACE FUNCTION public.upsert_tournament_team_config(
  p_tournament_id uuid,
  p_team_size integer,
  p_total_teams integer DEFAULT 2,
  p_roster_type text DEFAULT 'fixed',
  p_points_rule jsonb DEFAULT '{}'::jsonb,
  p_allow_substitutions boolean DEFAULT false,
  p_notes text DEFAULT NULL
)
RETURNS public.tournament_team_configs
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
  -- INSERT ... ON CONFLICT ... DO UPDATE, returning the full row
$$;
```

Callers pass validated values from the wizard; the RPC enforces positive integers and updates `updated_at` automatically.

### upsert_tournament_individual_config

Same pattern as the team config RPC but targeted at individual-format toggles (tee intervals, cut lines, handicap adjustments).

```sql
CREATE OR REPLACE FUNCTION public.upsert_tournament_individual_config(
  p_tournament_id uuid,
  p_tee_time_interval_minutes integer DEFAULT NULL,
  p_cut_line integer DEFAULT NULL,
  p_handicap_adjustment_rule text DEFAULT NULL,
  p_notes text DEFAULT NULL
)
RETURNS public.tournament_individual_configs
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
  -- INSERT ... ON CONFLICT ... DO UPDATE
$$;
```

### upsert_tournament_day_with_sessions

Creates or updates a tournament day plus its nested sessions in one call, ensuring the schedule stays atomic.

```sql
CREATE OR REPLACE FUNCTION public.upsert_tournament_day_with_sessions(
  p_tournament_id uuid,
  p_day_number smallint,
  p_date date,
  p_sessions jsonb DEFAULT '[]'::jsonb
)
RETURNS public.tournament_days
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
  -- Upsert the day, delete removed sessions, then upsert each JSON session payload
$$;
```

Each session object expects `session_number`, `name`, `match_format`, optional `max_matches`, `points_per_match`, and a boolean `is_team_format` flag.

### get_tournament_days_with_sessions

Helper view RPC that returns each tournament day with a JSON array of its sessions so the UI can render or edit the schedule quickly.

```sql
CREATE OR REPLACE FUNCTION public.get_tournament_days_with_sessions(
  p_tournament_id uuid
)
RETURNS TABLE (
  day_id uuid,
  day_number smallint,
  date date,
  tournament_id uuid,
  created_at timestamptz,
  updated_at timestamptz,
  sessions jsonb
)
LANGUAGE sql
SECURITY DEFINER
AS $$
  SELECT ... jsonb_agg(...) AS sessions FROM tournament_days LEFT JOIN tournament_sessions ...
$$;
```

### get_tournament_format_config

Returns both the team and individual config rows (if they exist) in a single response.

```sql
CREATE OR REPLACE FUNCTION public.get_tournament_format_config(
  p_tournament_id uuid
)
RETURNS TABLE (
  team_config jsonb,
  individual_config jsonb
)
LANGUAGE sql
SECURITY DEFINER
AS $$
  SELECT to_jsonb(team.*), to_jsonb(individual.*)
  FROM tournament_team_configs team
  FULL OUTER JOIN tournament_individual_configs individual ON true
  WHERE COALESCE(team.tournament_id, individual.tournament_id) = p_tournament_id;
$$;
```

These helper RPCs keep the admin UI thin while guaranteeing every update happens through validated, security-definer functions.

### upsert_document_metadata

Insert or update a metadata row for a PDF stored in the `documents` bucket. Called immediately after uploading the file to Storage.

```sql
create or replace function public.upsert_document_metadata(
  p_storage_path text,
  p_doc_type text,
  p_version text,
  p_title text
)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.documents (storage_path, doc_type, version, title, uploaded_by)
  values (
    p_storage_path,
    p_doc_type,
    p_version,
    p_title,
    auth.uid()
  )
  on conflict (doc_type, version)
    do update set
      storage_path = excluded.storage_path,
      title = excluded.title,
      uploaded_at = now(),
      uploaded_by = auth.uid();
$$;
```

### get_latest_document

Return the most recently uploaded document for a given type. Used by the app to fetch Code of Conduct, Rules, and Bylaws PDFs.

```sql
create or replace function public.get_latest_document(p_doc_type text)
returns table (
  id uuid,
  storage_path text,
  doc_type text,
  version text,
  title text,
  uploaded_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  select d.id, d.storage_path, d.doc_type, d.version, d.title, d.uploaded_at
  from public.documents d
  where d.doc_type = p_doc_type
  order by d.uploaded_at desc
  limit 1;
$$;
```

### update_season

Updates an existing season with proper RLS permissions. Uses SECURITY DEFINER to bypass RLS policies.

```sql
CREATE OR REPLACE FUNCTION public.update_season(
  p_id UUID,
  p_name TEXT DEFAULT NULL,
  p_start_date DATE DEFAULT NULL,
  p_end_date DATE DEFAULT NULL,
  p_is_active BOOLEAN DEFAULT NULL,
  p_description TEXT DEFAULT NULL,
  p_season_type TEXT DEFAULT NULL
)
RETURNS public.seasons
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_season public.seasons;
  v_updates JSONB = '{}'::JSONB;
  field_rec RECORD;
BEGIN
  -- Validate season_type if provided
  IF p_season_type IS NOT NULL AND p_season_type NOT IN ('team_based', 'individual', 'tournament') THEN
    RAISE EXCEPTION 'Invalid season_type: %. Must be one of: team_based, individual, tournament', p_season_type;
  END IF;

  -- Build the updates object with only non-null fields
  IF p_name IS NOT NULL THEN
    v_updates = v_updates || jsonb_build_object('name', p_name);
  END IF;
  
  IF p_start_date IS NOT NULL THEN
    v_updates = v_updates || jsonb_build_object('start_date', p_start_date);
  END IF;
  
  IF p_end_date IS NOT NULL THEN
    v_updates = v_updates || jsonb_build_object('end_date', p_end_date);
  END IF;
  
  IF p_description IS NOT NULL THEN
    v_updates = v_updates || jsonb_build_object('description', p_description);
  END IF;

  IF p_season_type IS NOT NULL THEN
    v_updates = v_updates || jsonb_build_object('season_type', p_season_type);
  END IF;
  
  -- Handle is_active separately since it requires deactivating other seasons
  IF p_is_active IS NOT NULL THEN
    v_updates = v_updates || jsonb_build_object('is_active', p_is_active);
    
    -- If setting to active, deactivate all other seasons
    IF p_is_active = TRUE THEN
      UPDATE public.seasons
      SET is_active = FALSE
      WHERE id != p_id AND is_active = TRUE;
    END IF;
  END IF;
  
  -- Apply updates if there are any
  IF jsonb_typeof(v_updates) != 'null' AND jsonb_typeof(v_updates) != 'object' OR jsonb_array_length(jsonb_object_keys(v_updates)) > 0 THEN
    -- Update the season using the dynamic fields
    UPDATE public.seasons
    SET updated_at = NOW()
    WHERE id = p_id;
    
    -- Apply each field update individually
    FOR field_rec IN SELECT * FROM jsonb_each(v_updates)
    LOOP
      EXECUTE format('UPDATE public.seasons SET %I = $1 WHERE id = $2', field_rec.key)
      USING field_rec.value, p_id;
    END LOOP;
  END IF;
  
  -- Get the updated season
  SELECT * INTO v_season FROM public.seasons WHERE id = p_id;
  RETURN v_season;
EXCEPTION
  WHEN OTHERS THEN
    RAISE;
END;
$$;
```

**Parameters:**
- `p_id` (uuid): ID of the season to update
- `p_name` (text, optional): New name for the season
- `p_start_date` (date, optional): New start date
- `p_end_date` (date, optional): New end date
- `p_is_active` (boolean, optional): Whether this season is active
- `p_description` (text, optional): Optional description

**Returns:** The updated season record

**Notes:**
- This function uses SECURITY DEFINER to bypass RLS policies
- Only provided parameters will be updated (NULL parameters are ignored)
- If the season is set as active, it will automatically deactivate all other seasons
- Season type validation ensures only valid types are accepted

## Individual Season Functions

The following functions are specifically designed for managing individual (head-to-head) seasons:

### create_individual_match

Creates a head-to-head match between two individual players using single-player teams.

```sql
CREATE OR REPLACE FUNCTION public.create_individual_match(
    p_player1_id UUID,
    p_player2_id UUID,
    p_date DATE,
    p_course_id UUID,
    p_week_number INTEGER,
    p_season_id UUID,
    p_tee_time TIME DEFAULT '10:00:00'
)
RETURNS public.matches
```

**Parameters:**
- `p_player1_id` (uuid): ID of the first player
- `p_player2_id` (uuid): ID of the second player  
- `p_date` (date): Match date
- `p_course_id` (uuid): Course where match is played
- `p_week_number` (integer): Week number in season
- `p_season_id` (uuid): Individual season ID
- `p_tee_time` (time): Optional tee time (defaults to 10:00 AM)

**Usage:**
- Only works with seasons where `season_type = 'individual'`
- Automatically finds single-player teams for each player
- Creates standard match record using team infrastructure

### create_individual_season_teams

Creates single-player teams for all participants in an individual season.

```sql
CREATE OR REPLACE FUNCTION public.create_individual_season_teams(
    p_season_id UUID,
    p_player_ids UUID[]
)
RETURNS INTEGER
```

**Parameters:**
- `p_season_id` (uuid): Individual season ID
- `p_player_ids` (uuid[]): Array of player IDs to create teams for

**Returns:** Number of teams created

**Usage:**
- Creates one team per player with team name = player name
- Each player is assigned position 1 in their team
- Only works with individual seasons

### generate_round_robin_pairings

Generates a fair round-robin schedule where each player plays every other player once.

```sql
CREATE OR REPLACE FUNCTION public.generate_round_robin_pairings(
    p_season_id UUID,
    p_total_weeks INTEGER DEFAULT 16
)
RETURNS JSONB
```

**Parameters:**
- `p_season_id` (uuid): Individual season ID
- `p_total_weeks` (integer): Maximum weeks in season (default 16)

**Returns:** JSONB object containing week-by-week pairings

**Usage:**
- Automatically creates fair matchups for all players
- Ensures each player plays every other player exactly once
- Returns structured data for match creation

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

### get_unlinked_players

Returns players who do not have auth account mappings.

```sql
CREATE OR REPLACE FUNCTION get_unlinked_players()
RETURNS TABLE (
  id uuid,
  name text,
  email text,
  phone text,
  is_active boolean,
  created_at timestamptz,
  updated_at timestamptz
) 
LANGUAGE sql
SECURITY DEFINER
AS $$
  SELECT 
    p.id,
    p.name,
    p.email,
    p.phone,
    p.is_active,
    p.created_at,
    p.updated_at
  FROM players p
  LEFT JOIN player_auth_mappings pam ON p.id = pam.player_id
  WHERE pam.player_id IS NULL
    AND p.is_active = true
  ORDER BY p.name;
$$;
```

**Usage:**
- Used by admin interface to identify players without auth account links
- Essential for player-auth mapping management

### get_all_player_auth_mappings

Returns ALL player-auth mappings with comprehensive player information. This is the recommended function for admin interfaces.

```sql
CREATE OR REPLACE FUNCTION get_all_player_auth_mappings()
RETURNS TABLE (
  mapping_id uuid,
  player_id uuid,
  player_name text,
  player_email text,
  player_phone text,
  player_is_active boolean,
  auth_user_id uuid,
  mapping_email text,
  linked_at timestamptz,
  linked_by uuid,
  is_verified boolean,
  notes text,
  created_at timestamptz,
  updated_at timestamptz
) 
LANGUAGE sql
SECURITY DEFINER
AS $$
  SELECT 
    pam.id as mapping_id,
    p.id as player_id,
    p.name as player_name,
    p.email as player_email,
    p.phone as player_phone,
    COALESCE(p.is_active, true) as player_is_active,
    pam.auth_user_id,
    pam.email as mapping_email,
    pam.linked_at,
    pam.linked_by,
    COALESCE(pam.is_verified, true) as is_verified,
    pam.notes,
    pam.created_at,
    pam.updated_at
  FROM player_auth_mappings pam
  LEFT JOIN players p ON pam.player_id = p.id
  ORDER BY pam.linked_at DESC;
$$;
```

**Usage:**
- **Recommended for admin interfaces** - returns ALL mappings without filtering
- Uses LEFT JOIN to include mappings even if player record is missing
- Provides comprehensive player information for admin decision-making
- Replaces get_linked_players for complete data visibility

### get_all_unlinked_players

Returns ALL players who do not have auth account mappings, regardless of active status.

```sql
CREATE OR REPLACE FUNCTION get_all_unlinked_players()
RETURNS TABLE (
  id uuid,
  name text,
  email text,
  phone text,
  player_index numeric,
  date_of_birth date,
  year_joined integer,
  is_active boolean,
  created_at timestamptz,
  updated_at timestamptz
) 
LANGUAGE sql
SECURITY DEFINER
AS $$
  SELECT 
    p.id,
    p.name,
    p.email,
    p.phone,
    p.index as player_index,
    p.date_of_birth,
    p.year_joined,
    COALESCE(p.is_active, true) as is_active,
    p.created_at,
    p.updated_at
  FROM players p
  LEFT JOIN player_auth_mappings pam ON p.id = pam.player_id
  WHERE pam.player_id IS NULL
  ORDER BY p.name;
$$;
```

**Usage:**
- **Recommended for admin interfaces** - returns ALL unlinked players
- Does not filter by active status for complete visibility
- Provides comprehensive player information for linking decisions
- Replaces get_unlinked_players for complete data access

### get_linked_players (Updated)

Returns players with their auth account mapping information. **Updated to remove filtering issues.**

```sql
CREATE OR REPLACE FUNCTION get_linked_players()
RETURNS TABLE (
  mapping_id uuid,
  player_id uuid,
  player_name text,
  player_email text,
  auth_user_id uuid,
  linked_at timestamptz,
  linked_by uuid,
  is_verified boolean,
  notes text
) 
LANGUAGE sql
SECURITY DEFINER
AS $$
  SELECT 
    pam.id as mapping_id,
    p.id as player_id,
    p.name as player_name,
    p.email as player_email,
    pam.auth_user_id,
    pam.linked_at,
    pam.linked_by,
    COALESCE(pam.is_verified, true) as is_verified,
    pam.notes
  FROM player_auth_mappings pam
  LEFT JOIN players p ON pam.player_id = p.id
  ORDER BY pam.linked_at DESC;
$$;
```

**Usage:**
- **Fixed version** - removed `WHERE p.is_active = true` filter that was causing incomplete results
- Now returns ALL player-auth mappings for complete admin visibility
- Maintained for backward compatibility with existing code
- **Recommendation**: Use `get_all_player_auth_mappings()` for new implementations

### link_player_to_auth

Safely creates a new player-auth mapping with validation.

### check_auth_email_exists

Validates whether a given email exists in Supabase `auth.users`. Used before password reset requests so the UI can surface “email not found” feedback without leaking additional information.

```sql
CREATE OR REPLACE FUNCTION public.check_auth_email_exists(
  p_email text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = auth, public
AS $$
DECLARE
  v_exists boolean;
BEGIN
  SELECT EXISTS(
    SELECT 1
    FROM auth.users
    WHERE lower(email) = lower(p_email)
  ) INTO v_exists;

  RETURN v_exists;
END;
$$;

GRANT EXECUTE ON FUNCTION public.check_auth_email_exists(text)
  TO anon, authenticated, service_role;
```

### check_player_email_exists

Confirms that a matching record already exists in the `players` table before self-service signup proceeds.

```sql
CREATE OR REPLACE FUNCTION public.check_player_email_exists(
  p_email text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_exists boolean;
BEGIN
  SELECT EXISTS(
    SELECT 1
    FROM public.players
    WHERE lower(email) = lower(p_email)
  ) INTO v_exists;

  RETURN v_exists;
END;
$$;

GRANT EXECUTE ON FUNCTION public.check_player_email_exists(text)
  TO anon, authenticated, service_role;
```

### check_email_auth_status

Comprehensive email status check for signup/login flow. Returns the status of an email across auth users, players, and player_auth_mappings tables.

**Returns JSON with:**
- `auth_exists` (boolean): Email exists in auth.users table
- `player_exists` (boolean): Email exists in players table  
- `player_id` (uuid | null): Player ID if player exists
- `player_name` (text | null): Player name if player exists
- `is_claimed` (boolean): Player is already linked to an auth account
- `status` (text): One of:
  - `'auth_exists'` - Email has auth account (should login, not register)
  - `'unclaimed_player'` - Player exists but no auth account (can claim)
  - `'no_record'` - No auth or player record (can create new account)

```sql
CREATE OR REPLACE FUNCTION public.check_email_auth_status(
  p_email text
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_normalized_email text;
  v_auth_exists boolean := false;
  v_player_id uuid;
  v_player_name text;
  v_is_claimed boolean := false;
BEGIN
  v_normalized_email := lower(trim(p_email));
  
  -- Check if email exists in auth.users
  SELECT EXISTS(
    SELECT 1 FROM auth.users WHERE lower(email) = v_normalized_email
  ) INTO v_auth_exists;
  
  -- Check if email exists in players table
  SELECT id, name INTO v_player_id, v_player_name
  FROM public.players
  WHERE lower(email) = v_normalized_email
  LIMIT 1;
  
  -- If player exists, check if they're already linked to an auth account
  IF v_player_id IS NOT NULL THEN
    SELECT EXISTS(
      SELECT 1 FROM public.player_auth_mappings WHERE player_id = v_player_id
    ) INTO v_is_claimed;
  END IF;
  
  RETURN json_build_object(
    'auth_exists', v_auth_exists,
    'player_exists', v_player_id IS NOT NULL,
    'player_id', v_player_id,
    'player_name', v_player_name,
    'is_claimed', v_is_claimed,
    'status', CASE
      WHEN v_auth_exists THEN 'auth_exists'
      WHEN v_player_id IS NOT NULL AND NOT v_is_claimed THEN 'unclaimed_player'
      ELSE 'no_record'
    END
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.check_email_auth_status(text)
  TO anon, authenticated, service_role;
```

**Usage Notes:**
- Called from Register page to check if email already has an auth account
- Called from Login page to detect if user should create account instead
- Enables the "claim existing player" flow for pre-created player records

```sql
CREATE OR REPLACE FUNCTION link_player_to_auth(
  p_player_id uuid,
  p_auth_user_id uuid,
  p_email text DEFAULT NULL,
  p_notes text DEFAULT NULL,
  p_linked_by uuid DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  result json;
  existing_player_mapping uuid;
  existing_auth_mapping uuid;
BEGIN
  -- Check if player is already linked
  SELECT player_id INTO existing_player_mapping
  FROM player_auth_mappings
  WHERE player_id = p_player_id;
  
  IF existing_player_mapping IS NOT NULL THEN
    RETURN json_build_object(
      'success', false,
      'error', 'Player is already linked to an auth account'
    );
  END IF;
  
  -- Check if auth user is already linked
  SELECT auth_user_id INTO existing_auth_mapping
  FROM player_auth_mappings
  WHERE auth_user_id = p_auth_user_id;
  
  IF existing_auth_mapping IS NOT NULL THEN
    RETURN json_build_object(
      'success', false,
      'error', 'Auth account is already linked to a player'
    );
  END IF;
  
  -- Create the mapping
  INSERT INTO player_auth_mappings (
    player_id,
    auth_user_id,
    email,
    notes,
    linked_by,
    is_verified
  ) VALUES (
    p_player_id,
    p_auth_user_id,
    p_email,
    p_notes,
    p_linked_by,
    true
  );
  
  RETURN json_build_object(
    'success', true,
    'message', 'Player successfully linked to auth account'
  );
  
EXCEPTION
  WHEN OTHERS THEN
    RETURN json_build_object(
      'success', false,
      'error', SQLERRM
    );
END;
$$;
```

**Parameters:**
- `p_player_id` (uuid): ID of the player to link
- `p_auth_user_id` (uuid): ID of the auth user account
- `p_email` (text, optional): Email address for the mapping
- `p_notes` (text, optional): Notes about the linking
- `p_linked_by` (uuid, optional): ID of the admin who created the link

**Returns:** JSON object with success status and message/error

**Usage:**
- Used by admin interface for manual player-auth linking
- Includes validation to prevent duplicate mappings

### unlink_player_from_auth

Safely removes a player-auth mapping.

```sql
CREATE OR REPLACE FUNCTION unlink_player_from_auth(
  p_mapping_id uuid,
  p_unlinked_by uuid DEFAULT NULL,
  p_reason text DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  result json;
  mapping_exists boolean;
BEGIN
  -- Check if mapping exists
  SELECT EXISTS(
    SELECT 1 FROM player_auth_mappings WHERE id = p_mapping_id
  ) INTO mapping_exists;
  
  IF NOT mapping_exists THEN
    RETURN json_build_object(
      'success', false,
      'error', 'Mapping not found'
    );
  END IF;
  
  -- Delete the mapping
  DELETE FROM player_auth_mappings
  WHERE id = p_mapping_id;
  
  RETURN json_build_object(
    'success', true,
    'message', 'Player successfully unlinked from auth account'
  );
  
EXCEPTION
  WHEN OTHERS THEN
    RETURN json_build_object(
      'success', false,
      'error', SQLERRM
    );
END;
$$;
```

**Parameters:**
- `p_mapping_id` (uuid): ID of the mapping to remove
- `p_unlinked_by` (uuid, optional): ID of the admin who removed the link
- `p_reason` (text, optional): Reason for unlinking

**Returns:** JSON object with success status and message/error

**Usage:**
- Used by admin interface to remove player-auth mappings
- Provides safe deletion with validation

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

**Live active-season table** for player statistics and rankings. Updated throughout the season as matches are completed. When a season ends, data is snapshotted into `player_season_recap` via `finalize_season_recap()`.

**Note:** This table does NOT store `team_position` (lineup position 1–6). Position must be looked up at query time by joining `team_players` on `(player_id, team_id)`. The mobile leaderboard uses the `get_player_leaderboard` RPC instead of querying this table directly, as the RPC aggregates live from `player_matches` and handles the position join correctly.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| player_id | uuid | NO | | Foreign key to players.id |
| season_id | uuid | NO | | Foreign key to seasons.id |
| team_id | uuid | NO | | Foreign key to teams.id |
| player_name | text | NO | | Player name (denormalized) |
| team_name | text | NO | | Team name (denormalized) |
| matches_played | integer | YES | 0 | Number of matches played |
| matches_won | integer | YES | 0 | Number of matches won |
| total_points | numeric | YES | 0 | Total points earned |
| average_points | numeric | YES | 0 | Average points per match |
| average_gross_score | numeric | YES | 0 | Average gross score |
| average_net_score | numeric | YES | 0 | Average net score |
| low_gross_score | numeric | YES | 0 | Lowest gross score |
| low_net_score | numeric | YES | 0 | Lowest net score |
| final_rank | integer | YES | 0 | Current season ranking (recalculated by `recalculate_season_rankings`) |
| created_at | timestamp with time zone | YES | now() | Record creation timestamp |
| updated_at | timestamp with time zone | YES | now() | Record update timestamp |

**Constraints:**
- `UNIQUE(player_id, season_id)` — one row per player per season

**Relationships:**
- `player_id` references `players(id)` ON DELETE CASCADE
- `season_id` references `seasons(id)`
- `team_id` references `teams(id)`

**Lifecycle:**
- Populated/updated by `refresh_player_season_statistics(player_id, season_id)` — called automatically when `player_matches` are completed
- Rankings recalculated by `recalculate_season_rankings(season_id)`
- At season end, snapshotted to `player_season_recap` via `finalize_season_recap(season_id)`

**Used by:** `playerRepository.ts` (player profile stats). Mobile `LeaderboardScreen.js` uses `get_player_leaderboard` RPC for the active season leaderboard instead.

### player_index_history

Tracks a player's handicap index **per league week per season** — one row per `(player_id, season_id, week_number)`. A missing row for a week means there was no calculable index that week (treat as a gap, not a zero — e.g. a holiday bye week has no matches, so no row). Feeds the per-player weekly trend chart on the profile and the index_change_leaderboard view. Season-level starting/ending index summaries live on `player_season_recap` instead, not here.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| player_id | uuid | NO | | Foreign key to players.id |
| season_id | uuid | NO | | Foreign key to seasons.id |
| week_number | integer | NO | | League week (matches.week_number) this snapshot was calculated as of |
| index_value | numeric | NO | | The handicap index value as of that week |
| recorded_at | timestamptz | NO | NOW() | When this row was written/last updated |
| source | text | YES | 'manual' | Source of the record: admin_backfill, etc. |

**Relationships:**
- `player_id` references `players(id)` ON DELETE CASCADE
- `season_id` references `seasons(id)` ON DELETE CASCADE

**Constraints:**
- UNIQUE constraint on `(player_id, season_id, week_number)` — one snapshot per player per season per week

**RLS Policies:**
- Authenticated users can read index history
- Admins (via `is_admin`) can insert, update, and delete index history records

**RPCs:**
- `admin_backfill_player_index_history(p_season_id)` — Admin-only. For every player rostered in the season (`player_season_statistics`) and every week that has matches (`matches`), calculates that player's combined index as of that week's match date via the `_as_of` function chain and upserts a row on `(player_id, season_id, week_number)`. Weeks with no matches are skipped automatically. Returns counts `{players, weeks, rows_written, rows_skipped_no_data}`. Re-runnable.
- `admin_set_player_manual_starting_index(p_player_id, p_value)` — Admin-only. Sets/clears the `players.manual_starting_index` fallback.
- `get_player_last_20_gross_as_of(p_player_id, p_as_of_date)`, `get_player_9h_differentials_as_of(...)`, `compute_player_index_from_gross_as_of(...)`, `get_player_tournament_differentials_as_of(...)`, `compute_player_tournament_index_as_of(...)`, `compute_player_combined_index_as_of(...)` — parallel, date-bounded mirrors of the live index-calculation pipeline, used by the backfill above and by `finalize_season_recap` (to compute `player_season_recap.starting_index`). Kept fully separate from the live functions so this tooling can't affect real-time index calculation.
  - **2026-08-24 fix:** `get_player_tournament_differentials_as_of` / `compute_player_tournament_index_as_of` had drifted from the live tournament index functions after `20260812_weighted_round_appears_n_times.sql` rewrote the weighting model (2x/3x rounds now expand into N copies in the pool; plain average of best-N, no separate multiplier weighting). The `_as_of` versions still used the old `sum(diff*mult)/sum(mult)` formula, causing `player_index_history` weekly snapshots (Index Trend chart) to diverge from the live Index Breakdown for players with weighted tournament rounds. Patched in `20260824_fix_tournament_index_as_of_weighted_copies.sql` to match. **Any season with weighted tournament rounds needs `admin_backfill_player_index_history` re-run** to refresh the stale weekly snapshots (they're a cache, not auto-recomputed).

Note: the older `record_player_starting_index` RPC (single starting-index-per-season model) was **dropped** — that concept moved to `player_season_recap.starting_index`, computed by `finalize_season_recap`.

**`refresh_player_season_recap(p_season_id uuid)`** — Upserts `player_season_recap` rows from live `player_matches` data using `INSERT ... ON CONFLICT (season_id, player_id) DO UPDATE`. Safe to run mid-season or at season end without losing existing rows. Computes all existing fields plus `forfeits` (count of `player_absent = true` rows), `tournament_rounds_played`, `tournament_avg_gross`, `tournament_best_diff` (from `tournament_round_results`), and `tournament_index` (via `compute_player_tournament_index`). Also recomputes `final_rank_overall`, `final_rank_by_position`, and `index_performance_ratio`. Granted to `authenticated`.

**`finalize_season_recap(p_season_id uuid, p_overwrite boolean default false)`** — Admin-only season-end snapshot. Writes both `team_season_recap` and `player_season_recap` (refresh only writes player recap). Uses `ON CONFLICT DO UPDATE` by default; when `p_overwrite = true`, deletes existing rows first for a clean rebuild. Now matches `refresh_player_season_recap` for all player columns (tournament stats, forfeits, index_change_leaderboard sourcing). See `db-functions.md` for full details.

### index_change_leaderboard

View aggregating `player_index_history` per `(player, season)`: compares the **earliest recorded week** to the **latest recorded week**. Both endpoints come from the weekly table, so it's fully season-scoped (works for past seasons, not just the active one). Lower index is better — `trend='improved'` means the index dropped. Used by the Index Change Leaderboard page.

| Column | Type | Description |
|--------|------|-------------|
| player_id | uuid | Player ID |
| season_id | uuid | Season ID |
| starting_week | integer | Earliest recorded week number |
| current_week | integer | Latest recorded week number |
| starting_index | numeric | Index value at the earliest recorded week |
| current_index | numeric | Index value at the latest recorded week |
| percent_change | numeric | Percent change from starting to current index |
| index_performance_ratio | numeric | (starting_index + C) / (current_index + C), where C = `seasons.index_performance_constant`. >1 means the index dropped (improved). NULL-guarded when denominator ≤ 0. |
| trend | text | 'improved' (dropped), 'increased', or 'unchanged' |
| player_name | text | Player name |
| season_name | text | Season name |

**Usage:**
- Used by IndexHistory page to show leaderboard of index improvements/drops
- Sorted by percent_change to show most improved or most increased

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
| year_joined | integer | YES | | Calendar year player joined SAPS |
| skipped_years | integer[] | NO | '{}' | Years player skipped participation (excluded from tenure calculations) |
| discord_handle | text | YES | | Player's Discord handle/username |
| profile_photo_url | text | YES | | URL to the player's profile photo stored in Supabase Storage (profile-photos bucket) |
| manual_starting_index | numeric(5,2) | YES | | Admin-entered fallback starting index, used by the index-history backfill only when there's no match/tournament history before the season-start cutoff to calculate one from |
| created_at | timestamp with time zone | YES | now() | Record creation timestamp |
| updated_at | timestamp with time zone | YES | now() | Record update timestamp |

### player_auth_mappings

Maps historical player records to authentication user accounts. This table solves the ID mismatch problem between existing player data and auth user accounts.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| player_id | uuid | NO | | Foreign key to players.id |
| auth_user_id | uuid | NO | | Foreign key to auth.users.id |
| email | text | YES | | Email address used for mapping |
| linked_at | timestamp with time zone | NO | now() | When the mapping was created |
| linked_by | uuid | YES | | Foreign key to auth.users.id (admin who created mapping) |
| is_verified | boolean | NO | false | Whether the mapping has been verified |
| notes | text | YES | | Additional notes about the mapping |

**Relationships:**
- `player_id` references `players(id)` ON DELETE CASCADE
- `auth_user_id` references `auth.users(id)` ON DELETE CASCADE
- `linked_by` references `auth.users(id)`

**Constraints:**
- UNIQUE constraint on `player_id` (one player = one auth account)
- UNIQUE constraint on `auth_user_id` (one auth account = one player)

**Usage:**
- Enables linking historical player data to new auth accounts
- Supports both automatic email-based linking and manual admin linking
- Provides audit trail for account linking operations
- Essential for the player-auth mapping system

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
| season_type | text | NO | 'team_based' | Type of season: 'team_based', 'individual', 'tournament' |
| start_date | date | NO | | Season start date |
| end_date | date | NO | | Season end date |
| is_active | boolean | YES | false | Whether season is active |
| created_at | timestamp with time zone | YES | now() | Record creation timestamp |
| handicap_match_weight | numeric(4,3) | NO | 0.660 | Weight applied to match-play index in combined handicap blend (0–1) |
| handicap_tournament_weight | numeric(4,3) | NO | 0.340 | Weight applied to tournament index in combined handicap blend (0–1) |
| index_performance_constant | numeric | NO | 11.228571 | Additive constant C in the index performance ratio (start+C)/(current+C). Adjustable per season in the admin handicap config. |
| handicap_tournament_best_n | integer | YES | NULL | Use only the best N tournament differentials. NULL = use all available |
| handicap_tournament_last_m | integer | YES | NULL | Only look at the last M tournament rounds. NULL = use all available |

**Season Types:**
- `team_based`: Traditional 6-player teams competing against each other
- `individual`: Head-to-head matches between individual players (using single-player teams)
- `tournament`: Special tournament events with custom formats

**Handicap Weight Notes:**
- `handicap_match_weight` + `handicap_tournament_weight` should sum to 1.0 (enforced by convention, not a DB constraint)
- If a player has no tournament scores for the season, `players.index` is based purely on match play regardless of weights
- Changing weights only affects future index recalculations — past `players.index` values are preserved per-row snapshots
- Added 2026-02-26

### team_players

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | uuid_generate_v4() | Primary key |
| team_id | uuid | NO |  | Foreign key to teams.id |
| player_id | uuid | NO |  | Foreign key to players.id |
| position | integer | NO |  | Player's position within team |
| created_at | timestamp with time zone | YES | now() | Record creation timestamp |
| updated_at | timestamp with time zone | YES | now() | Record update timestamp |

#### Indexes

To improve update and delete performance and reduce locking during `save_team` operations, the following non-unique indexes are added:

- team_id, player_id composite index – speeds lookups/updates that match both keys and also supports deletes by team_id
- team_id, position composite index – supports ordering and positional updates per team
- player_id index – supports lookups by player across teams

SQL:

```sql
CREATE INDEX IF NOT EXISTS idx_team_players_team_id_player_id ON public.team_players (team_id, player_id);
CREATE INDEX IF NOT EXISTS idx_team_players_team_id_position ON public.team_players (team_id, position);
CREATE INDEX IF NOT EXISTS idx_team_players_player_id ON public.team_players (player_id);
```

#### Roster Ordering Semantics

- Players within a team must be ordered by handicap index (`players.index`) ascending, with null indexes sorted last. Ties are broken by player name (ascending) then player ID.
- Positions are contiguous starting at 1. The client/service assigns positions before saving so downstream pairing logic is deterministic.

#### Reorder Positions RPC

`reorder_team_positions_by_index(p_team_id uuid, p_season_id uuid DEFAULT NULL) → json`

Resorts all players on a team by handicap index (`players.index` ASC, nulls last), updating `team_players.position` to contiguous integers starting at 1. Used at the end of a scoring period (e.g., after week 4) to re-rank the lineup before the next half of the season.

**Algorithm:**
1. Validates the team exists (and belongs to `p_season_id` if provided)
2. Moves all players to temporary positions (`position + 1000`) to avoid unique constraint violations
3. Iterates players ordered by `COALESCE(p.index, 999) ASC`, then `p.name ASC`, then `p.id ASC`
4. Assigns final positions 1, 2, 3… in that order

**Returns JSON:** `{ success, updated_count, message, team_id }` or `{ success: false, error, sqlstate }`

**Invoked by:** Admin UI → "Reorder Team Positions" / "Reorder All Teams" buttons in `TestDataTools.tsx` via `TeamPositionService.reorderTeamPositionsByIndex()`.

> ⚠️ This function exists in the database but has no migration file. If Supabase is reset, it must be recreated manually from the last known definition.

#### Season-wide Uniqueness Constraint

To enforce that a player can belong to at most one team per season, a constraint trigger validates the season of the target team against any existing assignment for the same player.

SQL:

```sql
CREATE OR REPLACE FUNCTION public.trg_enforce_player_unique_per_season()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_season_id uuid;
BEGIN
  SELECT season_id INTO v_season_id FROM public.teams WHERE id = NEW.team_id;
  IF v_season_id IS NULL THEN
    RAISE EXCEPTION 'Cannot determine season for team %', NEW.team_id;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.team_players tp
    JOIN public.teams t ON t.id = tp.team_id
    WHERE tp.player_id = NEW.player_id
      AND t.season_id = v_season_id
      AND tp.team_id <> NEW.team_id
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '23505',
      MESSAGE = format('Player %s is already assigned to another team in season %s', NEW.player_id, v_season_id);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_player_unique_per_season ON public.team_players;
CREATE CONSTRAINT TRIGGER trg_enforce_player_unique_per_season
AFTER INSERT OR UPDATE OF team_id, player_id ON public.team_players
DEFERRABLE INITIALLY IMMEDIATE
FOR EACH ROW
EXECUTE PROCEDURE public.trg_enforce_player_unique_per_season();
```

Deployment: Constraint trigger deployed to Supabase cloud on 2025-08-20.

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

View that pre-joins `player_matches` with player names, team assignments (season-scoped), match details, course, and tee information. Rebuilt 2026-02-19 to fix incorrect player names and team assignments.

#### Schema

| Column | Type | Nullable | Description |
|--------|------|----------|-------------|
| id | uuid | YES | Player match ID (from player_matches) |
| match_id | uuid | YES | Reference to matches.id |
| player_id | uuid | YES | Player's ID |
| opponent_id | uuid | YES | Opponent's player ID |
| tee_time | text | YES | Scheduled tee time |
| tee_id | uuid | YES | **DEPRECATED** alias for player_tee_id — kept for backward compatibility |
| player_tee_id | uuid | YES | Reference to tees.id — tee used by this player |
| opponent_tee_id | uuid | YES | Reference to tees.id — tee used by opponent |
| position | integer | YES | Lineup slot (1–6) for this match — same for both player and opponent since they always face same-position opponents |
| nine_played | text | YES | NinePlayed enum value (front/back) |
| gross_score | numeric | YES | Player's gross score |
| net_score | numeric | YES | Player's net score |
| points | numeric | YES | Points earned by player |
| opponent_gross_score | numeric | YES | Opponent's gross score |
| opponent_net_score | numeric | YES | Opponent's net score |
| opponent_points | numeric | YES | Points earned by opponent |
| player_handicap | numeric | YES | Player's handicap at time of match |
| opponent_handicap | numeric | YES | Opponent's handicap at time of match |
| player_handicap_index | numeric | YES | Alias for player_handicap |
| opponent_handicap_index | numeric | YES | Alias for opponent_handicap |
| scorecard_image_url | text | YES | Public URL of uploaded scorecard photo |
| status | text | YES | Player match status |
| created_at | timestamptz | YES | Record creation timestamp |
| updated_at | timestamptz | YES | Record update timestamp |
| date | date | YES | Match date (from matches) |
| week_number | integer | YES | Week number of the match |
| match_status | text | YES | Match-level status (from matches) |
| course_id | uuid | YES | Reference to courses.id |
| season_id | uuid | YES | Reference to seasons.id |
| home_team_id | uuid | YES | Home team ID (from matches) |
| away_team_id | uuid | YES | Away team ID (from matches) |
| course_name | text | YES | Course name |
| player_name | text | YES | Player's full name (from players table) |
| opponent_name | text | YES | Opponent's full name (from players table) |
| team_id | uuid | YES | Player's team ID for this season |
| team_name | text | YES | Player's team name for this season |
| opponent_team_id | uuid | YES | Opponent's team ID for this season |
| opponent_team_name | text | YES | Opponent's team name for this season |
| opponent_actual_team_id | uuid | YES | Alias for opponent_team_id (backward compatibility) |
| opponent_actual_team_name | text | YES | Alias for opponent_team_name (backward compatibility) |
| player_tee_name | text | YES | Name of the tee used by this player |
| opponent_tee_name | text | YES | Name of the tee used by opponent |

#### Key Design Notes
- **`player_name` / `opponent_name`** come directly from the `players` table via `player_id` / `opponent_id` — not from `team_players`.
- **Team assignment is season-scoped:** `team_players` is joined using `team_id IN (SELECT id FROM teams WHERE season_id = m.season_id)` to prevent players who have been on different teams across seasons from getting the wrong team.
- **`position`** is taken directly from `player_matches.position` — it represents the lineup slot (1–6) and applies to both player and opponent since they always face same-position opponents.
- **`tee_id`** is a deprecated alias for `player_tee_id`, kept for backward compatibility.

#### Description
This view simplifies queries that need complete player match data by pre-joining all relevant tables. It is the primary source for match history, upcoming matches, and in-progress match lookups in the application.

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

### admin_upsert_board_member(p_id uuid, p_position_title text, p_player_id uuid, p_is_voting boolean, p_is_active boolean, p_start_date date, p_end_date date, p_display_order integer)

Creates or updates a `board_members` row via a `SECURITY DEFINER` function for admin UI usage.

- **p_id**: Optional row id; when NULL, inserts a new position.
- **p_position_title**: Position title (required).
- **p_player_id**: Optional assigned player id.
- **p_is_voting** / **p_is_active**: Flags for board role behavior.
- **p_start_date** / **p_end_date**: Optional assignment dates.
- **p_display_order**: Optional manual display order.
- **Returns**: `jsonb` with `success` and `id` (or error message).

### admin_delete_board_member(p_id uuid)

Deletes a board member position via a `SECURITY DEFINER` admin function.

- **p_id**: Board member row id.
- **Returns**: `jsonb` with `success` and deleted `id` (or error message).

### admin_swap_board_member_order(p_member_a_id uuid, p_member_b_id uuid)

Swaps `display_order` between two `board_members` rows via a `SECURITY DEFINER` admin function.

- **p_member_a_id**: First row id.
- **p_member_b_id**: Second row id.
- **Returns**: `jsonb` with `success` (or error message).

## Foreign Key Relationships

The following foreign key relationships are defined in the database schema:

| Table | Column | References Table | References Column |
|-------|--------|-----------------|------------------|
| board_members | player_id | players | id |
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
| player_auth_mappings | player_id | players | id |
| player_auth_mappings | auth_user_id | auth.users | id |
| player_auth_mappings | linked_by | auth.users | id |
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
| tournaments | course_id | courses | id |
| tournaments | season_id | seasons | id |
| tournaments | user_id | auth.users | id |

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

### get_session_match_team_colors()

Returns team IDs, names, and colors for a session match. Uses default colors if not set.

```sql
CREATE OR REPLACE FUNCTION public.get_session_match_team_colors(p_session_match_id uuid)
RETURNS TABLE (
  home_team_id uuid,
  home_team_name text,
  home_team_color text,
  away_team_id uuid,
  away_team_name text,
  away_team_color text
)
```

**Parameters:**
- `p_session_match_id` - UUID of the session match

**Returns:**
| Column | Type | Description |
|--------|------|-------------|
| home_team_id | uuid | ID of the home team |
| home_team_name | text | Name of the home team |
| home_team_color | text | Hex color code (defaults to #1976d2 if not set) |
| away_team_id | uuid | ID of the away team |
| away_team_name | text | Name of the away team |
| away_team_color | text | Hex color code (defaults to #9c27b0 if not set) |

**Usage:**
```sql
SELECT * FROM public.get_session_match_team_colors('session_match_id_here');
```

### populate_player_matches_for_week()

Enhanced function that populates player matches for a specific week using canonical one-row-per-pairing logic.

Current behavior delegates each team match to `populate_player_matches_for_match(p_match_id)`, which enforces stable player/opponent orientation and prevents mirrored duplicate rows.

```sql
CREATE OR REPLACE FUNCTION public.populate_player_matches_for_week(
    p_week_number INTEGER,
    p_season_id UUID DEFAULT NULL -- Optional: specify season, defaults to active season
) 
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_season_id UUID;
    v_season_type TEXT;
    v_match RECORD;
    v_home_players RECORD;
    v_away_players RECORD;
    v_result JSONB := jsonb_build_object('matches_processed', 0, 'player_matches_created', 0, 'season_type', '');
    v_matches_processed INTEGER := 0;
    v_player_matches_created INTEGER := 0;
BEGIN
    -- Get season ID (use provided or active season)
    IF p_season_id IS NOT NULL THEN
        v_season_id := p_season_id;
    ELSE
        SELECT id INTO v_season_id FROM seasons WHERE is_active = TRUE LIMIT 1;
    END IF;

    IF v_season_id IS NULL THEN
        RAISE EXCEPTION 'No season specified and no active season found';
    END IF;

    -- Get season type and adapt behavior accordingly
    SELECT season_type INTO v_season_type FROM seasons WHERE id = v_season_id;
    
    -- For individual seasons: Create simple 1v1 player matches
    -- For team_based seasons: Use original 6-player team logic with position-based pairing
    -- For tournament seasons: Use team-based logic with tournament-specific rules
    
    RETURN v_result;
END;
$$;
```

**Parameters:**
- `p_week_number` (integer): Week number to populate matches for
- `p_season_id` (uuid, optional): Specific season ID, defaults to active season

**Returns:** JSONB object with:
- `matches_processed`: Number of matches processed
- `player_matches_created`: Number of player match records created
- `season_type`: Type of season processed
- `nine_to_play`: Effective nine assignment (`front`, `back`, or `mixed`)

**Season Type Behavior:**
- **Individual seasons**: Rebuilds canonical 1v1 pairings for each match in the selected week
- **Team-based seasons**: Rebuilds canonical position-based pairings for each match in the selected week
- **Tournament seasons**: Uses the same canonical per-match rebuild pattern

**Usage:**
```sql
-- Populate matches for week 5 of active season
SELECT populate_player_matches_for_week(5);

-- Populate matches for specific individual season
SELECT populate_player_matches_for_week(3, 'individual-season-uuid-here');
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
        -- Get tee IDs for this course by name
        SELECT id INTO v_blue_tee_id 
        FROM tees 
        WHERE course_id = v_match.course_id AND lower(name) = 'blue' 
        LIMIT 1;
        
        SELECT id INTO v_white_tee_id 
        FROM tees 
        WHERE course_id = v_match.course_id AND lower(name) = 'white' 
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
                
                -- Insert one canonical player match row for the pairing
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
                    LEAST(v_home_players.player_id, v_away_players.player_id),
                    GREATEST(v_home_players.player_id, v_away_players.player_id),
                    v_player_tee_time::TEXT,
                    v_home_players.position,
                    v_nine_played,
                    v_tee_id_used,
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

> **Tournament tables have been moved to a dedicated file: [`db-schema-tournaments.md`](./db-schema-tournaments.md)**
>
> Tables: `tournaments`, `tournament_teams`, `tournament_players`, `tournament_rounds`, `tournament_scores`, `tournament_round_results`, `tournament_individual_configs`, `tournament_days`, `tournament_sessions`, `tournament_session_matches`, `tournament_match_results`, `tournament_player_match_scores`, `tournament_hole_scores`, `tournament_player_points`, `tournament_team_configs`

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

### player_merge_audit

Stores an audit trail for player merge operations, capturing snapshots of both players before merge and tracking all changes made.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| source_player_id | uuid | NO | | The player ID that was merged and deleted |
| target_player_id | uuid | NO | | The player ID that was kept |
| source_player_snapshot | jsonb | NO | | Full snapshot of source player before merge |
| target_player_snapshot | jsonb | NO | | Full snapshot of target player before merge |
| field_overrides | jsonb | NO | '{}' | Field overrides applied during merge |
| table_counts | jsonb | NO | '{}' | Count of rows updated per table |
| auth_action | jsonb | YES | | Details of auth mapping changes |
| performed_by | uuid | YES | | References `auth.users(id)` - admin who performed merge |
| notes | text | YES | | Warnings or additional notes |
| created_at | timestamptz | NO | now() | When the merge was performed |

**RLS:**
- Enabled
- SELECT: Admins only

### merge_players

Merges two player records, updating all foreign key references across the database. Supports field-by-field selection of personal information and dry-run mode for previewing changes.

```sql
CREATE OR REPLACE FUNCTION public.merge_players(
  p_source_player_id uuid,      -- Player to merge and delete
  p_target_player_id uuid,      -- Player to keep
  p_field_overrides jsonb DEFAULT '{}'::jsonb,  -- Field-by-field overrides
  p_preferred_auth_user_id uuid DEFAULT NULL,   -- Which auth user to keep if both have mappings
  p_dry_run boolean DEFAULT false               -- Preview mode (rollback changes)
)
RETURNS jsonb
```

**Parameters:**
- `p_source_player_id`: The player ID that will be merged into the target and deleted
- `p_target_player_id`: The player ID that will be kept
- `p_field_overrides`: JSON object with field names as keys to override on target (e.g., `{"name": "John Doe", "email": "john@example.com"}`)
- `p_preferred_auth_user_id`: If both players have auth mappings, specify which auth user to keep
- `p_dry_run`: When true, performs all operations but rolls back, returning counts of what would change

**Returns:** JSON object with:
- `success`: boolean
- `dry_run`: boolean
- `source_player_id`: uuid
- `target_player_id`: uuid
- `field_overrides_applied`: jsonb
- `table_updates`: jsonb (counts per table)
- `warnings`: array of warning messages

**Tables Updated:**
- `scores` (player_id, opponent_id)
- `players_match_scores`
- `player_matches` (player_id, opponent_id)
- `player_statistics_base`
- `player_season_recap`
- `player_season_tee_preferences`
- `team_players`
- `tournament_players`
- `tournament_scores`
- `tournament_hole_scores`
- `tournament_player_match_scores`
- `tournament_player_points`
- `tournament_match_results` (confirmation fields)
- `historical_scorecards`
- `player_side_games`
- `player_auth_mappings`
- `tournament_session_matches` (metadata JSON)

**Usage Examples:**
```sql
-- Dry run to preview merge
SELECT merge_players(
  'source-player-uuid',
  'target-player-uuid',
  '{"name": "Preferred Name", "email": "preferred@email.com"}'::jsonb,
  NULL,
  true  -- dry_run
);

-- Execute merge with field overrides
SELECT merge_players(
  'source-player-uuid',
  'target-player-uuid',
  '{"name": "John Smith", "phone": "555-1234"}'::jsonb
);

-- Merge with preferred auth user
SELECT merge_players(
  'source-player-uuid',
  'target-player-uuid',
  '{}'::jsonb,
  'preferred-auth-user-uuid'
);
```

### get_player_reference_counts

Returns counts of references to a player across all tables. Useful for merge preview UI.

```sql
CREATE OR REPLACE FUNCTION public.get_player_reference_counts(p_player_id uuid)
RETURNS jsonb
```

**Returns:** JSON object with table names as keys and reference counts as values

---

## Draft System Tables

### drafts

Stores draft session information and status for team-based seasons.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| season_id | uuid | NO | | Foreign key to seasons.id |
| team_count | integer | NO | | Number of teams (2-20, typically 8, 12, 16, or 18) |
| status | text | NO | 'setup' | Draft status (setup, scheduled, in_progress, completed, cancelled) |
| current_round | integer | NO | 1 | Current draft round (1-6) |
| current_pick_index | integer | NO | 0 | Current pick index within round |
| snake_direction | text | NO | 'forward' | Snake draft direction (forward, reverse) |
| draft_date | timestamptz | YES | | When draft is scheduled to start |
| created_at | timestamptz | NO | NOW() | When draft was created |
| updated_at | timestamptz | NO | NOW() | When draft was last updated |

**Relationships:**
- `season_id` → `seasons(id)` (ON DELETE CASCADE)

**Constraints:**
- `team_count` CHECK: team_count BETWEEN 2 AND 20
- `status` CHECK: status IN ('setup', 'scheduled', 'in_progress', 'completed', 'cancelled')
- `snake_direction` CHECK: snake_direction IN ('forward', 'reverse')
- `current_round` CHECK: current_round BETWEEN 1 AND 6

**Indexes:**
- Primary key on `id`
- Index on `season_id`
- Index on `status`

### draft_picks

Stores draft pick records and player pool assignments. Captains are pre-assigned to teams, while pool players wait to be drafted.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| draft_id | uuid | NO | | Foreign key to drafts.id |
| team_id | uuid | YES | | Foreign key to teams.id (NULL for pool players) |
| player_id | uuid | NO | | Foreign key to players.id |
| round_number | integer | NO | | Draft round (1-6) |
| pick_number | integer | NO | | Pick number within round |
| position_bucket | integer | NO | | Position assignment (1-6, 1=captains, 2-6=pool) |
| picked_at | timestamptz | YES | NOW() | When player was picked (NULL for pool players) |
| picked_by | uuid | YES | | Auth user who made the pick (NULL for pool players) |

**Relationships:**
- `draft_id` → `drafts(id)` (ON DELETE CASCADE)
- `team_id` → `teams(id)` (ON DELETE CASCADE)
- `player_id` → `players(id)` (ON DELETE CASCADE)
- `picked_by` → `auth.users(id)` (ON DELETE SET NULL)

**Constraints:**
- `round_number` CHECK: round_number BETWEEN 1 AND 6
- `position_bucket` CHECK: position_bucket BETWEEN 1 AND 6

**Indexes:**
- Primary key on `id`
- Index on `draft_id`
- Index on `team_id`
- Index on `player_id`
- Index on `draft_id` WHERE `team_id IS NULL` (for finding pool players)

**Draft Pool Logic:**
- **Captains**: `position_bucket = 1`, `team_id` assigned, `picked_at` set
- **Pool Players**: `position_bucket = 2-6`, `team_id = NULL`, `picked_at = NULL`
- **When Drafted**: `team_id` gets assigned, `picked_at` gets set, `picked_by` gets set

**Player Distribution (12-team example):**
- Position 1: 12 captains (pre-assigned to teams)
- Position 2: 12 players (in pool, 12 per position)
- Position 3: 12 players (in pool, 12 per position)
- Position 4: 12 players (in pool, 12 per position)
- Position 5: 12 players (in pool, 12 per position)
- Position 6: 12 players (in pool, 12 per position)

---

### draft_queue

Stores captain pre-selected player wishlists for upcoming draft picks. Allows captains to build an ordered queue of preferred players before their turn.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| draft_id | uuid | NO | | Foreign key to drafts.id |
| team_id | uuid | NO | | Foreign key to teams.id |
| player_id | uuid | NO | | Foreign key to players.id (the queued player) |
| owner_player_id | uuid | YES | | Foreign key to players.id (the captain who owns this queue entry) |
| queue_order | integer | NO | | Position in the queue (1 = first pick) |
| created_by | uuid | YES | | Auth user who added this entry |
| created_at | timestamptz | NO | NOW() | When entry was created |

**Relationships:**
- `draft_id` → `drafts(id)` (ON DELETE CASCADE)
- `team_id` → `teams(id)` (ON DELETE CASCADE)
- `player_id` → `players(id)` (ON DELETE CASCADE)
- `owner_player_id` → `players(id)` (ON DELETE CASCADE)
- `created_by` → `auth.users(id)` (ON DELETE SET NULL)

**Constraints:**
- UNIQUE on `(draft_id, owner_player_id, player_id)` — a player can only appear once per captain's queue

**Indexes:**
- Primary key on `id`
- Index on `(draft_id, team_id)`
- Index on `(draft_id, owner_player_id)`
- Index on `player_id`

**RLS Policies:**
- Captains can view/manage their own queue entries (filtered by `owner_player_id`)
- Admins can view/manage any queue entries

---

### historical_tournament_scores

Stores legacy 9-hole tournament scores imported from the 2025 SAPS HCP Worksheet. Used as a **fallback** by `get_player_tournament_differentials` when a player has zero real `tournament_round_results` for a given season. Once real tournament data accumulates the historical rows are automatically ignored.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | uuid | NO | gen_random_uuid() | Primary key |
| player_id | uuid | NO | | Foreign key to players.id |
| season_id | uuid | YES | | Foreign key to seasons.id |
| round_number | integer | NO | | Round ordering (1 = newest, 20 = oldest) |
| course_nickname | text | NO | | Short name from spreadsheet ("sat", "Friday", "widgi", etc.) |
| gross_score | integer | NO | | 9-hole gross score |
| rating | numeric(5,2) | NO | | 9-hole course rating |
| slope | integer | NO | | Slope rating |
| differential | numeric(6,2) | NO | | 9-hole differential: (gross - rating) * 113 / slope |
| source | text | NO | '2025 SAPS HCP Worksheet' | Import source identifier |
| created_at | timestamptz | NO | now() | Record creation timestamp |
| updated_at | timestamptz | NO | now() | Record update timestamp |

**Relationships:**
- `player_id` → `players(id)` ON DELETE CASCADE
- `season_id` → `seasons(id)` ON DELETE SET NULL

**Indexes:**
- Primary key on `id`
- Composite index on `(player_id, season_id)`
- Composite index on `(player_id, round_number)`

**RLS Policies:**
- Authenticated users can SELECT
- Service role has full access
- Admins can INSERT/UPDATE/DELETE (via player_auth_mappings → admins check)

**Admin RPC Functions:**
- `import_historical_tournament_9h_score(text, integer, text, integer, numeric, integer, numeric, text)` — resolves player by name, inserts one row
- `import_historical_tournament_9h_scores_batch(jsonb)` — batch wrapper accepting JSON array
- `admin_clear_historical_tournament_scores()` — deletes all rows (admin-only)

**Pipeline Integration:**
- `get_player_tournament_differentials(uuid, uuid)` checks for real `tournament_round_results` first; if none exist, falls back to `historical_tournament_scores`
- Historical 9h differentials are returned as `differential_9h_eq` directly (already 9-hole scale) and `differential_18h` is the value × 2 for display consistency

---
