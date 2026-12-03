# Database Functions and Stored Procedures

This document contains all stored procedures, functions, and RPC calls available in the SAPS Golf App database.

## Player Statistics Functions

### `update_player_statistics_from_match()`

**Type:** Trigger Function  
**Returns:** TRIGGER  
**Usage:** Automatically called when player_matches table is updated

**Description:**
Trigger function that automatically updates player_statistics_base when player_matches are completed with scores.

- Triggered on INSERT or UPDATE of player_matches table
- Only processes matches with completed scores (gross_score and net_score not null)
- Calculates aggregated statistics for the player from all completed matches
- Updates or inserts record in player_statistics_base table
- Recalculates positions/rankings for all players after update

**SQL Definition:**
```sql
CREATE OR REPLACE FUNCTION update_player_statistics_from_match()
RETURNS TRIGGER AS $$
-- Function body handles automatic statistics updates
$$;

CREATE TRIGGER trigger_update_player_statistics
    AFTER INSERT OR UPDATE ON player_matches
    FOR EACH ROW
    EXECUTE FUNCTION update_player_statistics_from_match();
```

### `admin_backfill_player_statistics()`

**Parameters:** None  
**Returns:** TABLE(processed_players INTEGER, total_matches INTEGER, success BOOLEAN, message TEXT)  
**Usage:** `SELECT * FROM admin_backfill_player_statistics();`

**Description:**
Admin function to backfill player_statistics_base table from all completed player_matches.

- Clears existing player_statistics_base data
- Processes all completed player_matches to rebuild statistics
- Calculates matches_played, total_points, averages for each player
- Updates player positions based on total_points ranking
- Returns summary of processing results

## Handicap Index Functions

These functions compute a player's 9-hole handicap index using the last up to 20 nine-hole rounds with a recorded gross score, following the standard approach: compute 9H differentials per round, take the lowest 8, average and multiply by 0.96, then truncate to one decimal.

### `get_player_last_20_gross(p_player_id uuid)`

**Returns:** TABLE(match_id uuid, round_date date, course_id uuid, course_name text, tee_id uuid, tee_name text, nine_played text, gross_total integer)

**Description:**
Returns the last up to 20 nine-hole gross totals for the player with basic context (date, course, tee, and which nine was played).

- Source of truth: `public.player_matches.gross_score` for the player and match.
- Includes only rows where `player_matches.gross_score` is NOT NULL.
- Does NOT require the parent team match (`public.matches.status`) to be `completed`.
- `nine_played` is passed through from `player_matches.nine_played` so downstream differential functions know whether to use front or back nine rating/slope.

> **Updated 2026-02-25:** Added `nine_played` to the result set.

**Usage (Supabase JS):**
```ts
const { data, error } = await supabase.rpc('get_player_last_20_gross' as any, {
  p_player_id: '<player-uuid>'
});
```

### `get_player_9h_differentials(p_player_id uuid)`

**Returns:** TABLE(match_id uuid, round_date date, course_name text, tee_name text, nine_played text, gross_total integer, rating numeric, slope integer, differential numeric)

**Description:**
Augments `get_player_last_20_gross` with the correct per-nine tee rating/slope and computes the 9-hole differential per round.

**Formula:**
```
differential = ROUND((gross_total - nine_rating) * 113.0 / nine_slope, 2)
```

**Rating/slope resolution (per row):**
- `nine_played = 'front'` → uses `tees.front_nine_rating` / `tees.front_nine_slope`
- `nine_played = 'back'`  → uses `tees.back_nine_rating`  / `tees.back_nine_slope`
- Legacy fallback (per-nine columns NULL) → uses `tees.rating / 2.0` / `tees.slope`

Returns NULL differential when slope ≤ 0 or rating is unavailable.

> **Updated 2026-02-25:** Previously used `(rating / 2.0)` and the 18-hole `slope` for all rows, which gave inaccurate results when front and back nines have different ratings/slopes. Now uses the dedicated `front_nine_*` / `back_nine_*` columns on `tees` directly (no division needed since those are already 9-hole values).

**Usage:**
```ts
const { data, error } = await supabase.rpc('get_player_9h_differentials' as any, {
  p_player_id: '<player-uuid>'
});
```

### `compute_player_index_from_gross(p_player_id uuid)`

**Returns:** numeric (player index) or null

**Description:**
Takes the lowest 8 differentials from up to 20 (from `get_player_9h_differentials`), averages them, multiplies by 0.96, and truncates to one decimal. Returns null if fewer than 8 non-null differentials are available.

**Usage:**
```ts
const { data, error } = await supabase.rpc('compute_player_index_from_gross' as any, {
  p_player_id: '<player-uuid>'
});
```

### `update_player_index_from_gross(p_player_id uuid)`

**Returns:** numeric (new index) or null

**Description:**
Updates `players.index` using a stability policy:
- Gate: keep the current/seed index until at least 3 valid rounds are available.
- Blend: from 3 to 7 rounds, progressively blend the seed with the computed index; full weight by 8 rounds.
- Cap: limit per-update movement to ±1.0 around the stored index.
When 8+ rounds exist, the computed index (lowest 8 differentials × 0.96, truncated to 1 decimal) is used at full weight. Returns the stored value after blending/cap.

**Usage:**
```ts
const { data, error } = await supabase.rpc('update_player_index_from_gross' as any, {
  p_player_id: '<player-uuid>'
});
```

### `update_all_player_indexes()`

**Returns:** TABLE(player_id uuid, player_name text, new_index numeric, updated boolean)

**Description:**
Admin utility: iterates all active players and calls `update_player_index_combined` so the same gate/blend/cap policy and tournament blending is applied. Returns one row per player with the resulting stored index and a boolean indicating non-null result.

> **Updated 2026-02-26:** Now calls `update_player_index_combined` instead of `update_player_index_from_gross` to include tournament score weighting.

**Usage:**
```ts
const { data, error } = await supabase.rpc('update_all_player_indexes' as any);
```

---

## Combined Handicap Index Functions

These functions extend the base match-play index to include 18-hole tournament scores, blended using season-level weight configuration stored on the `seasons` table.

### Season Config Columns (on `seasons` table)

| Column | Type | Default | Description |
|--------|------|---------|-------------|
| `handicap_match_weight` | numeric(4,3) | 0.660 | Weight applied to match-play index (0–1) |
| `handicap_tournament_weight` | numeric(4,3) | 0.340 | Weight applied to tournament index (0–1) |
| `handicap_tournament_best_n` | integer | NULL | Take only the best N tournament differentials. NULL = use all |
| `handicap_tournament_last_m` | integer | NULL | Only consider the last M tournament rounds. NULL = use all |

### `get_player_tournament_differentials(p_player_id uuid, p_season_id uuid)`

**Returns:** TABLE(tournament_score_id uuid, tournament_name text, round_date date, gross_total integer, rating numeric, slope integer, differential_18h numeric, differential_9h_eq numeric)

**Description:**
Returns 18-hole tournament differentials for a player in a specific season, applying the season's `last_m` and `best_n` constraints.

- Joins `tournament_scores` → `tournament_players` → `tournaments` → `tournament_rounds` → `tees`
- Uses full 18-hole `tees.rating` and `tees.slope` (tournaments are always 18-hole)
- `differential_18h = ROUND((gross - rating) * 113 / slope, 2)`
- `differential_9h_eq = ROUND(differential_18h / 2.0, 2)` — converted for blending with 9h match index
- Applies `last_m` first (most recent M rounds), then `best_n` (lowest N differentials)
- Returns NULL differential when slope ≤ 0 or rating is missing

**Usage:**
```ts
const { data, error } = await supabase.rpc('get_player_tournament_differentials' as any, {
  p_player_id: '<player-uuid>',
  p_season_id: '<season-uuid>'
});
```

### `compute_player_tournament_index(p_player_id uuid, p_season_id uuid)`

**Returns:** numeric (9h-equivalent tournament index) or null

**Description:**
Averages the `differential_9h_eq` values from `get_player_tournament_differentials`, multiplies by 0.96, and truncates to 1 decimal. Returns NULL if the player has no tournament scores for the season. Even a single tournament round will produce a value.

**Usage:**
```ts
const { data, error } = await supabase.rpc('compute_player_tournament_index' as any, {
  p_player_id: '<player-uuid>',
  p_season_id: '<season-uuid>'
});
```

### `update_player_index_combined(p_player_id uuid)`

**Returns:** numeric (new stored index) or null

**Description:**
The primary index update function. Blends match-play and tournament indexes using the active season's weight config, applies a ±1.0 cap on movement, truncates to 1 decimal, and writes `players.index`.

**Blend logic:**
- If no tournament scores → `combined = match_index` (pure match play, unchanged behaviour)
- If no match scores → `combined = tournament_index` (edge case)
- If both present → `combined = (match_index × match_weight) + (tournament_index × tournament_weight)`
- Cap: movement clamped to ±1.0 from the currently stored index
- Returns NULL only if both components are NULL (player has zero scored rounds)

**Example (defaults: 66/34):**
```
match_index      = 3.3  (from 9h match play)
tournament_index = 5.0  (9h-equivalent of 18h tournament scores)
combined_raw     = 3.3 × 0.66 + 5.0 × 0.34 = 2.178 + 1.700 = 3.878 → 3.8
capped           = min(3.3 + 1.0, max(3.3 - 1.0, 3.8)) = 3.8  (within ±1.0)
```

**Usage:**
```ts
const { data, error } = await supabase.rpc('update_player_index_combined' as any, {
  p_player_id: '<player-uuid>'
});
```

**Triggers that call this function automatically:**
- `trigger_update_player_index_on_gross` — fires when `player_matches.gross_score` is set (match completion)
- `trigger_update_index_on_tournament_score` — fires when `tournament_scores.gross_score` is inserted or updated

### `get_player_handicap_card(p_player_id uuid)`

**Returns:** TABLE(round_date date, course_name text, tee_name text, nine_played text, gross_total integer, differential numeric)

**Description:**
Returns the last up to 20 nine-hole rounds with computed differentials suitable for rendering a "handicap card" view. Ordered by date desc. Differentials are computed using the correct per-nine rating/slope (see `get_player_9h_differentials`).

> **Updated 2026-02-25:** Added `nine_played` to the result set.

**Usage:**
```ts
const { data, error } = await supabase.rpc('get_player_handicap_card' as any, {
  p_player_id: '<player-uuid>'
});
```

## Match Management Functions

### `recalculate_player_match_handicaps(p_match_id uuid)`

**Parameters:**
- `p_match_id` (uuid): Team match ID

**Returns:** jsonb `{ rows_updated: integer }`

**Description:**
Recalculates `player_handicap` and `opponent_handicap` for every `player_matches` row in the given team match using current `players.index` values and the correct 9-hole tee slope.

Formula: `ROUND(index × slope / 113 / 2)`

- Resolves front/back nine slope from `tees.front_nine_slope` / `tees.back_nine_slope` based on `nine_played`; falls back to full `slope` then 113 if missing
- Uses `opponent_tee_id` for opponent slope, falls back to `player_tee_id`
- SECURITY DEFINER to bypass RLS

**Usage:**
```ts
const { data } = await (supabase as any).rpc('recalculate_player_match_handicaps', {
  p_match_id: '<match-uuid>'
});
// data.rows_updated: number of player_matches rows updated
```

---

### `start_week(p_week_number integer, p_season_id uuid)`

**Parameters:**
- `p_week_number` (integer): Week number to start
- `p_season_id` (uuid, optional): Season ID to scope the operation. NULL = all seasons

**Returns:** jsonb `{ player_matches_updated: integer, matches_updated: integer }`

**Description:**
Recalculates and locks handicaps for all player matches in a given week, then transitions match status from `scheduled` → `upcoming`.

Steps:
1. Finds all matches for the week (filtered by season if provided) with status `scheduled` or `upcoming`
2. Calls `recalculate_player_match_handicaps()` for each match
3. Updates `matches.status = 'upcoming'` where status was `scheduled`

- SECURITY DEFINER to bypass RLS
- Called by the admin **Start Week** button in Player Match Management

**Usage:**
```ts
const { data } = await (supabase as any).rpc('start_week', {
  p_week_number: 1,
  p_season_id: '<season-uuid>'
});
// data.player_matches_updated: total player_matches rows with updated handicaps
// data.matches_updated: number of matches transitioned to 'upcoming'
```

---

### `batch_update_player_match_handicaps(p_updates jsonb)`

**Parameters:**
- `p_updates` (jsonb): Array of update objects with player_match_id, player_handicap, opponent_handicap

**Returns:** TABLE(player_match_id uuid, success boolean, error_message text)  
**Usage:** Batch update player match handicaps for multiple player matches

### `complete_match(...)`

**Parameters:**
- `p_player_match_id` (uuid): Player's match ID
- `p_opponent_match_id` (uuid): Opponent's match ID
- `p_player_gross_total` (integer): Player's total gross score
- `p_player_net_total` (integer): Player's total net score
- `p_opponent_gross_total` (integer): Opponent's total gross score
- `p_opponent_net_total` (integer): Opponent's total net score
- `p_player_points` (numeric): Player's total points
- `p_opponent_points` (numeric): Opponent's total points

**Returns:** json  
**Description:** Completes a match by updating both player match records with final scores and points.

### `create_team_match(...)`

**Parameters:**
- `p_home_team_id` (uuid): Home team ID
- `p_away_team_id` (uuid): Away team ID
- `p_date` (text): Match date
- `p_course_id` (uuid): Course ID
- `p_course` (text): Course name
- `p_week_number` (integer): Week number
- `p_season_id` (uuid): Season ID
- `p_status` (text): Match status

**Returns:** jsonb  
**Description:** Creates a new team match record.

### `admin_delete_matches_for_season(p_season_id uuid)`

**Parameters:**
- `p_season_id` (uuid): Season to clear schedule for

**Returns:** jsonb  
**Description:** Admin-only helper to remove all team matches for a season, including dependent rows (`scores`, `player_matches`, optional edit/audit tables, and `calendar_events`) in FK-safe order.

### `admin_delete_matches_for_week(p_season_id uuid, p_week_number integer)`

**Parameters:**
- `p_season_id` (uuid): Season ID
- `p_week_number` (integer): Week number to remove

**Returns:** jsonb  
**Description:** Admin-only helper to remove all matches for one week in a season, including dependent records.

### `admin_update_week_course(p_season_id uuid, p_week_number integer, p_course_id uuid)`

**Parameters:**
- `p_season_id` (uuid): Season ID
- `p_week_number` (integer): Week number to update
- `p_course_id` (uuid): Course to assign to all matches in the target week

**Returns:** jsonb  
**Description:** Admin-only helper to bulk set the course for all matches in a week. Validates that the selected course exists in `season_tee_mappings` for that season.

### `reorder_team_positions_by_index(p_team_id uuid, p_season_id uuid)`

**Parameters:**
- `p_team_id` (uuid): Team ID to reorder positions for
- `p_season_id` (uuid, optional): Season ID for validation (can be NULL)

**Returns:** JSON with success status and details  
**Usage:** Reorders team player positions based on handicap index (best golfers first)

**Description:**
Automatically reorders all players on a team based on their handicap index, with the lowest handicap (best golfer) getting position 1.

- Validates team exists (optionally within specified season)
- Uses temporary position offset to avoid unique constraint violations during reordering
- Orders players by: handicap index ASC (nulls last), then name ASC, then ID ASC
- Updates team_players table with new positions
- Returns JSON with success status and count of updated players
- **Security:** SECURITY DEFINER to bypass RLS restrictions

**Return Format:**
```json
{
  "success": true,
  "updated_count": 6,
  "message": "Team positions reordered successfully. Updated 6 players.",
  "team_id": "uuid"
}
```

**Usage Example:**
```typescript
const { data, error } = await supabase.rpc('reorder_team_positions_by_index', {
  p_team_id: 'team-uuid',
  p_season_id: 'season-uuid'  // optional
});
```

**Notes:**
- Intended for admin use to automatically organize team rosters by skill level
- Handles null handicap indexes by placing those players last
- Uses conflict-safe two-phase update to prevent constraint violations

### `update_player_matches_for_team(team_id_param uuid)`

**Parameters:**
- `team_id_param` (uuid): Team whose reordered positions should be propagated

**Returns:** VOID  
**Usage:** Ensures player_matches pairings reflect current team_players by position for non-in-progress matches

**Description:**
Updates existing player_matches rows for all matches involving the given team where status is 'scheduled' or 'upcoming'. It keeps tee_time, tee_id, nine_played, and other scheduling details intact, and only adjusts player/opponent IDs based on the players currently assigned to each position for both teams.

- Processes each affected match and each position present in player_matches
- Fetches the player at that position for home and away teams from `team_players`
- If both sides have a player at the position, reassigns the pair such that the lower UUID is stored in `player_id` and the higher in `opponent_id` (stable orientation)
- Skips positions where either team lacks a player
- Does not modify matches with status 'in_progress' or 'completed'

**SQL Definition (summary):**
```sql
CREATE OR REPLACE FUNCTION public.update_player_matches_for_team(team_id_param uuid)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER AS $$
-- Iterates scheduled/upcoming matches for the team and updates player/opponent by position
$$;
```

**Notes:**
- Intended to be called after reordering team positions (e.g., via the "Reorder Selected Team" UI), or from admin flows that modify `team_players`
- Respects RLS via SECURITY DEFINER

### `populate_player_matches_for_match(p_match_id uuid)`

**Parameters:**
- `p_match_id` (uuid): Team match ID

**Returns:** VOID  
**Usage:** Rebuilds `player_matches` for a single match to reflect current team rosters, similar to the weekly populate function but scoped to one match.

**Description:**
Deletes existing `player_matches` for the given match and recreates one pairing per position (1–6) by matching the home and away players at the same position from `team_players`.

- Determines front/back rotation from `week_number` using the same 2-week alternating rule as `populate_player_matches_for_week`
- Assigns tee times with an 8-minute interval offset between front/back groups (positions 1–3 vs 4–6)
- Uses course tee color convention: positions 1–3 -> blue; 4–6 -> white
- Inserts a single `player_matches` row per position with stable orientation (lower UUID in `player_id`)
- Initializes a corresponding `scores` row keyed by `player_matches.id`
- Skips positions where one side lacks a player
- SECURITY DEFINER to safely operate under RLS

**Usage Example (Supabase JS):**
```ts
const { error } = await supabase.rpc('populate_player_matches_for_match' as any, {
  p_match_id: '00000000-0000-0000-0000-000000000000'
});
```

See also: `populate_player_matches_for_week(p_week_number integer)` for week-wide initialization.

## Course Management Functions

### `find_or_create_course(...)`

**Parameters:**
- `p_name` (text): Course name
- `p_city` (text, optional): City
- `p_state` (text, optional): State
- `p_country` (text, optional): Country

**Returns:** jsonb  
**Description:** Finds existing course or creates new one if not found.


### `save_team(p_team_id uuid, p_season_id uuid, p_name text, p_players jsonb)`

Creates or updates a team and synchronizes its player assignments atomically. SECURITY DEFINER to safely bypass RLS on `teams` and `team_players` for admin use.

**SQL Definition (summary):**
```sql
CREATE OR REPLACE FUNCTION public.save_team(
  p_team_id uuid,
  p_season_id uuid,
  p_name text,
  p_players jsonb
)
RETURNS public.teams
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- Create or update the team (UPSERT-like: update-or-insert)
  -- Differentially synchronize roster using a conflict-safe two-phase position update:
  --   1) delete removed players
  --   2) temporarily shift positions for remaining players to free targets
  --   3) set final positions from desired payload
  --   4) insert any new players
  -- Propagate roster/position changes to player_matches for scheduled/upcoming matches:
  --   PERFORM public.update_player_matches_for_team(v_team_id);
  -- Finally, return the saved team row
END;
$$;

GRANT EXECUTE ON FUNCTION public.save_team(uuid, uuid, text, jsonb) TO authenticated;

**Parameters:**
- `p_team_id` (uuid, nullable): Existing team ID to update; if null, a new team is created
- `p_season_id` (uuid): Season ID
- `p_name` (text): Team name
- `p_players` (jsonb): Array of `{ player_id: uuid, position: int }`

**Returns:** The saved `teams` row

**Notes:**
- Differentially synchronizes `team_players`:
  - Updates positions for existing players when changed
  - Inserts new players not already on the team
  - Deletes players no longer present in the payload
- Uses `gen_random_uuid()` (pgcrypto) for UUID generation
- Intended for admin operations to avoid RLS 406 errors
- Client should not append `.select()` after calling this RPC
- If `p_team_id` is provided but does not exist (no rows updated), the function creates a new team with a generated ID (UPSERT-like) to ensure exactly one row is always returned.
- After updating `team_players`, this function calls `update_player_matches_for_team(v_team_id)` to synchronize `player_matches` pairings for matches with status `scheduled` or `upcoming` without altering tee times or other scheduling details.
- If `p_players` is NULL, the roster is left unchanged (only the `teams` row is updated).
 - Roster sorting/positions: The client/service should sort the payload by player handicap index (`players.index`) ascending, nulls last, breaking ties by player name then ID, and assign positions 1..n before calling this RPC.
 - Season-wide uniqueness: Insertion/update of `team_players` is protected by the `trg_enforce_player_unique_per_season` constraint trigger, which prevents a player from being on more than one team within the same season. Conflicts raise SQLSTATE 23505 (unique_violation).
 - Permanent replacement semantics: Using this RPC to update a roster will propagate changes only to upcoming/scheduled matches via `update_player_matches_for_team`; completed or in-progress matches remain unchanged, and new players naturally start with 0 points.

**Usage Example (Supabase JS):**
```ts
const { data, error } = await supabase.rpc('save_team', {
  p_team_id: null,
  p_season_id: '00000000-0000-0000-0000-000000000000',
  p_name: 'Aces',
  p_players: [
    { player_id: '11111111-1111-1111-1111-111111111111', position: 1 },
    { player_id: '22222222-2222-2222-2222-222222222222', position: 2 }
  ]
});
```

**Error Notes:**
- Season uniqueness violations are enforced by `trg_enforce_player_unique_per_season` and surface as SQLSTATE 23505. Handle and report a clear message to the admin user.
- Do not chain `.select()` after the RPC call; the function returns the saved `teams` row directly.

#### Update (2025-08-21): Conflict-safe two-phase position update

To avoid transient unique constraint violations on `(team_id, position)` during swaps (e.g., player A moves to B's position while B still holds it), `save_team` now performs a two-phase update when `p_players` is provided:

1. Delete removed players.
2. Temporarily shift positions for remaining players on the team by a large offset (e.g., `position = position + 1000`) to free final target positions.
3. Set final positions for existing players from the desired payload.
4. Insert new players into their final positions.

This sequence guarantees no transient duplicates on `(team_id, position)` while preserving atomic behavior. No schema changes were required.

**Deployment:** Function deployed to Supabase cloud on 2025-08-20.

### `upsert_course_tee(...)`

**Parameters:**
- `p_course_id` (uuid): Course ID
- `p_tee_name` (text): Tee name
- `p_color` (text): Tee color
- `p_slope_rating` (integer): Slope rating
- `p_course_rating` (numeric): Course rating

**Returns:** jsonb  
**Description:** Creates or updates a tee for a course.

### `upsert_course_hole_data(...)`

**Parameters:**
- `p_course_id` (uuid): Course ID
- `p_tee_id` (uuid): Tee ID
- `p_hole_number` (integer): Hole number
- `p_par` (integer): Par for the hole
- `p_yardage` (integer): Yardage
- `p_stroke_index` (integer): Stroke index

**Returns:** jsonb  
**Description:** Creates or updates hole data for a course and tee.

### `delete_course_cascade(p_course_id uuid)`

**Returns:** jsonb  
**Description:** Deletes a course and all related data (tees, holes, matches, scores) in proper cascade order.

### `delete_courses_cascade(p_course_ids uuid[])`

**Returns:** jsonb  
**Description:** Batch deletion of multiple courses with cascade.

## Player Data Functions

### `create_player_for_signup(p_name text, p_email text, p_phone text, p_index numeric, p_date_of_birth text, p_year_joined integer)`

**Parameters:**
- `p_name` (text): Player's full name
- `p_email` (text): Player's email address (will be normalized to lowercase)
- `p_phone` (text, optional): Player's phone number
- `p_index` (numeric, default 0): Player's handicap index
- `p_date_of_birth` (text, optional): Player's date of birth
- `p_year_joined` (integer, optional): Calendar year the player joined SAPS

**Returns:** json `{id: uuid}`  
**Description:** Creates a new player record during self-service signup. Uses SECURITY DEFINER to bypass RLS policies.

**Process:**
- Normalizes email to lowercase
- Creates player with `is_active = false` (requires admin approval)
- Sets created_at and updated_at timestamps
- Returns the new player ID

**Security:** SECURITY DEFINER - accessible to authenticated and anonymous users

**Usage:**
```ts
const { data, error } = await supabase.rpc('create_player_for_signup' as any, {
  p_name: 'John Doe',
  p_email: 'john@example.com',
  p_phone: '555-1234',
  p_index: 12.5,
  p_date_of_birth: '1990-01-01',
  p_year_joined: 2021
});
// Returns: { id: 'uuid-of-new-player' }
```

**Notes:**
- This function is called automatically during the signup flow in `authService.ts`
- New players start as inactive until an admin approves them
- The function bypasses RLS because new users don't have insert permissions on the players table

### `get_player_by_email(p_email text)`

**Returns:** Player record or null  
**Description:** Retrieves player information by email address.

### `get_player_by_id(p_player_id uuid)`

**Returns:** Player record or null  
**Description:** Retrieves player information by player ID.

### `get_player_details(p_player_id uuid)`

**Returns:** Extended player information with team and statistics  
**Description:** Comprehensive player data including team membership and performance stats.

### `get_all_players()`

**Returns:** TABLE of all players  
**Description:** Returns all players in the system.

### `get_active_players()`

**Returns:** TABLE of active players  
**Description:** Returns only active players (those assigned to teams in current season).

## Match Data Functions

### `get_player_matches_by_status(p_player_id uuid, p_statuses text[])`

**Returns:** TABLE of player matches with extended information  
**Description:** Returns player matches filtered by status array (e.g., ['Upcoming', 'InProgress']).

### `get_player_matches_by_id(p_player_match_ids uuid[])`

**Returns:** TABLE of player matches  
**Description:** Returns specific player matches by their IDs.

### `get_match_details(p_match_id uuid)`

**Returns:** Complete match information with teams and players  
**Description:** Comprehensive match data including all participants and scores.

### `get_next_upcoming_match(p_player_id uuid)`

**Returns:** Next match for a player  
**Description:** Returns the next upcoming or in-progress match for a specific player.

### `get_player_next_match(p_player_id uuid)`

**Returns:** TABLE with next match details  
**Description:** Detailed information about player's next match including opponent and course data.

### `get_player_match_by_id(p_player_match_id uuid)`

**Parameters:**
- `p_player_match_id` (uuid): The `player_matches.id` to look up

**Returns:** `SETOF player_matches_extended`  
**Security:** SECURITY DEFINER  
**Description:** Returns the full extended player match row for a given `player_matches.id`, including all columns from the `player_matches_extended` view (player/opponent names, course, handicaps, scores, points, `scorecard_image_url`, etc.).

> **Note (2026-02-19):** Previously returned an explicit column list that omitted `scorecard_image_url`. Replaced with `SELECT * FROM player_matches_extended` so all view columns are always returned automatically.

**Usage:**
```ts
const { data, error } = await supabase.rpc('get_player_match_by_id', {
  p_player_match_id: '<player-match-uuid>'
});
```

### `update_scorecard_image_url(p_player_match_id uuid, p_image_url text)`

**Parameters:**
- `p_player_match_id` (uuid): The `player_matches.id` to update
- `p_image_url` (text): Public URL of the uploaded scorecard image in Supabase Storage

**Returns:** void  
**Security:** SECURITY DEFINER (bypasses RLS — storage upload already enforces auth)  
**Description:** Sets `scorecard_image_url` on a `player_matches` row and updates `updated_at`. Raises an exception if the row is not found.

**Usage:**
```ts
await (supabase as any).rpc('update_scorecard_image_url', {
  p_player_match_id: '<player-match-uuid>',
  p_image_url: 'https://…/scorecard.jpg'
});
```

### `remove_scorecard_image_url(p_player_match_id uuid)`

**Parameters:**
- `p_player_match_id` (uuid): The `player_matches.id` to clear

**Returns:** void  
**Security:** SECURITY DEFINER  
**Description:** Sets `scorecard_image_url` to NULL on a `player_matches` row and updates `updated_at`. Silent no-op if the row is not found.

**Usage:**
```ts
await (supabase as any).rpc('remove_scorecard_image_url', {
  p_player_match_id: '<player-match-uuid>'
});
```

## Scoring Functions

### `calc_point_value(...)`

**Parameters:**
- `p_hole_number` (integer): Hole number
- `p_player_id` (uuid): Player ID
- `p_player_gross_score` (integer): Player's gross score
- `p_opponent_gross_score` (integer): Opponent's gross score
- `p_player_handicap` (numeric): Player's handicap
- `p_opponent_handicap` (numeric): Opponent's handicap

**Returns:** numeric (point value)  
**Description:** Calculates point value for a hole based on net scores and handicaps.

### `get_player_match_scores(p_player_match_id uuid)`

**Returns:** TABLE of hole-by-hole scores  
**Description:** Returns all hole scores for a specific player match.

### `update_match_points(p_player_match_id uuid, p_player_points numeric, p_opponent_points numeric)`

**Parameters:**
- `p_player_match_id` (uuid): The player match ID from player_matches table
- `p_player_points` (numeric): Points earned by the player
- `p_opponent_points` (numeric): Points earned by the opponent

**Returns:** json  
**Description:** Updates match points for both players in a head-to-head match. Finds the opponent's player_matches record and updates both players' points simultaneously.

**Usage Example:**
```sql
-- Update match points after calculating hole-by-hole results
SELECT * FROM update_match_points(
  'player-match-uuid',
  8.5,
  3.5
);
```

### `update_player_score(p_player_match_id uuid, p_hole_number integer, p_score integer, p_is_player boolean)`

**Parameters:**
- `p_player_match_id` (uuid): The player match ID from player_matches table
- `p_hole_number` (integer): Hole number (1-9 for nine-hole matches)
- `p_score` (integer): The score for this hole
- `p_is_player` (boolean): true for main player, false for opponent

**Returns:** TABLE with columns:
- `id` (uuid): The player match ID
- `hole_number` (integer): The hole number
- `score` (integer): The updated score
- `updated_at` (timestamptz): When the score was updated

**Description:** Updates individual hole scores for a player in a match. Uses the scores table with columns p_hole1-p_hole9 for player scores and o_hole1-o_hole9 for opponent scores. Creates the score record if it doesn't exist (UPSERT operation).

**Implementation Details:**
- Validates hole number is between 1-9
- Dynamically determines column name based on p_is_player flag
- Uses INSERT...ON CONFLICT to handle both new records and updates
- Updates the updated_at timestamp on every change

**Usage Example:**
```sql
-- Update player's score for hole 3
SELECT * FROM update_player_score(
  'player-match-uuid',
  3,
  4,
  true
);

-- Update opponent's score for hole 5
SELECT * FROM update_player_score(
  'player-match-uuid',
  5,
  5,
  false
);
```

## Season and Team Functions

### `get_all_seasons()`

**Returns:** TABLE of all seasons  
**Description:** Returns all seasons in the system.

### `get_teams_by_season(p_season_id uuid)`

**Returns:** TABLE of teams for a specific season  
**Description:** Returns all teams participating in a given season.

### `populate_player_matches_for_week(p_week_number integer)`

**Returns:** Success/failure status  
**Description:** Rebuilds `player_matches` for all matches in a specific week using canonical one-row-per-pairing logic.

- Delegates each team match to `populate_player_matches_for_match(p_match_id)`
- Avoids mirrored duplicate rows (player/opponent and opponent/player)
- Keeps stable orientation per pairing
- Returns JSON payload with `matches_processed`, `player_matches_created`, `season_type`, and `nine_to_play`

**Updated Behavior:** Uses `get_player_tee_for_match()` to assign individual tees based on:
- Position-based season mapping (group 1 for positions 1-3, group 2 for positions 4-6)
- Optional age-adjusted player preference
- 60+ players use forward/group-2 mapping when age-adjusted is enabled
- 70+ players can use senior/group-3 mappings (or explicit senior tee selection)
- Fallback to group 2 mapping when group 3 is not configured

## Player Tee Preference Functions

### `get_player_tee_eligibility_info(p_player_id uuid, p_season_id uuid)`

**Returns:** TABLE with eligibility information  
**Description:** Returns player age, age-tier tee options (60+ forward/group-2 and 70+ senior/group-3), and current preference state.

**Returns:**
- `current_age` - Player's current age
- `eligible_age_overrides` - JSON array of age-tier mappings (60+ forward/group-2 and 70+ senior/group-3) with `eligible`/`years_until`
- `current_preference` - Current preferred tee name (if set)
- `current_preference_tee_id` - Current preferred tee id (if set)
- `uses_age_adjusted` - Whether using age-based vs position-based tees
- `preference_locked` - Whether preferences are locked for the season

### `update_player_tee_preference(p_player_id uuid, p_season_id uuid, p_preferred_tee_id uuid, p_use_age_adjusted_tee boolean, p_admin_override boolean)`

**Returns:** Boolean success  
**Description:** Updates a player's tee preference with validation and permission checks.

**Validation:**
- Player can update own preference; admins can override
- Enforces lock status (admin override required if locked)
- Requires DOB and age 60+ when enabling age-adjusted tees (unless admin override)
- Requires age 70+ for explicit `preferred_tee_id` senior tee selection (unless admin override)
- Stores `preferred_tee_id` and backfills legacy `preferred_tee_name`

### `get_player_tee_for_match(p_player_id uuid, p_season_id uuid, p_course_id uuid, p_position integer)`

**Returns:** UUID (tee_id)  
**Description:** Determines the actual tee ID a player should use for a specific match.

**Logic:**
1. Resolve position-based mapping (group 1 for positions 1-3, else group 2)
2. Load player's season preference
3. If age-adjusted is enabled and player is 70+, prefer course-matching `preferred_tee_id`
4. If age-adjusted is enabled and player is 70+, use season group 3 (senior) mapping when available
5. If age-adjusted is enabled and player is 60+, use season group 2 (forward) mapping
6. Else return position-based mapping

### `lock_tee_preferences_for_season(p_season_id uuid)`

**Returns:** Integer (count of locked preferences)  
**Description:** Locks all tee preferences for a season, preventing player changes (admin-only changes allowed).

**Usage:** Called when a season starts to prevent mid-season tee changes.

### `finalize_season_recap(p_season_id uuid, p_overwrite boolean default false)`

**Returns:** void  
**Security:** DEFINER (admin-only — checks `is_admin()` via `player_auth_mappings`)  
**Description:** Snapshots team and player results for a season into `team_season_recap` and `player_season_recap` tables. Uses `INSERT ... ON CONFLICT DO UPDATE` so it's safe to run multiple times. When `p_overwrite = true` it deletes existing recap rows for the season first (clean rebuild).

What it does:
- Aggregates team metrics from `matches` (matches_played, matches_won, total_points, points_for/against, average_points)
- Captures roster as JSON array from `team_players` ordered by `position`
- Ranks teams by total_points desc, then matches_won desc, then points_for desc
- Aggregates player metrics from `player_matches` within the season using the single-row-per-pair model (both player_id and opponent_id sides, only completed matches)
- Builds a `last20` JSON array of recent rounds (date, gross, net, points) for each player
- Computes `starting_index` from `index_change_leaderboard` (falls back to `compute_player_combined_index_as_of` then `players.manual_starting_index`)
- Sets `ending_index` from `index_change_leaderboard.current_index` (falls back to `players.index`)
- Computes `index_performance_ratio` = (starting_index + C) / (ending_index + C) using `seasons.index_performance_constant`
- Computes tournament stats: `forfeits`, `tournament_rounds_played`, `tournament_avg/low_gross`, `tournament_avg/low_net`, `tournament_best_diff`, `tournament_index` (via `compute_player_tournament_index`)
- Builds `last_tournament_scores` JSON (last 3 seasons of tournament rounds) and `tournament_season_scores` JSON (this season's tournament rounds)
- Ranks players overall and by position (total_points desc, wins desc, low_net asc)

Notes:
- Admin guard: raises exception 'Admin access required' if caller is not an admin.
- Default `p_overwrite` changed from `true` to `false` in the v2 migration (20260824).
- 2026-08-24: Upgraded to match `refresh_player_season_recap` capabilities — added tournament stats, admin guard, `index_change_leaderboard` for index sourcing, and ON CONFLICT upsert.

Usage:
```sql
SELECT public.finalize_season_recap('00000000-0000-0000-0000-000000000000'::uuid);
-- or with overwrite (clean rebuild)
SELECT public.finalize_season_recap('00000000-0000-0000-0000-000000000000'::uuid, true);
```

### `update_own_profile(p_name text, p_phone text, p_date_of_birth text, p_year_joined integer, p_discord_handle text)`

**Returns:** SETOF players  
**Security:** DEFINER  
**Description:** Allows an authenticated player to update their own profile. Looks up the player linked to the current `auth.uid()` via `player_auth_mappings` and updates only the provided (non-null) fields.

**Parameters (all optional):**
- `p_name` (text) — Player display name
- `p_phone` (text) — Phone number
- `p_date_of_birth` (text) — Date of birth (cast to date internally)
- `p_year_joined` (integer) — Calendar year joined SAPS
- `p_discord_handle` (text) — Discord username for league notifications

**Notes:**
- Uses `COALESCE` so only non-null parameters overwrite existing values
- Raises an exception if no player is linked to the calling auth user
- Automatically sets `updated_at = now()`
- Email and handicap index are intentionally excluded (managed by admin/system)

**Usage:**
```ts
const { data, error } = await supabase.rpc('update_own_profile', {
  p_name: 'John Smith',
  p_phone: '555-1234',
  p_discord_handle: 'johnsmith',
});
```

## Leaderboard Functions

### `get_player_leaderboard(season_id_param uuid DEFAULT NULL)`

**Security:** SECURITY DEFINER  
**Returns:** TABLE with columns:
- `player_id` uuid
- `player_name` text
- `player_index` text
- `team_id` uuid
- `team_name` text
- `team_position` integer
- `matches_played` bigint
- `matches_won` bigint
- `total_points` numeric
- `average_points` numeric
- `average_gross_score` numeric
- `average_net_score` numeric
- `low_gross_score` integer
- `low_net_score` integer
- `player_position` integer
- `overall_rank` integer
- `rank` integer
- `win_percentage` numeric

**Description:** Returns player leaderboard data for a specific season (or current active season if null). Aggregates stats from `player_matches` for both the `player_id` and `opponent_id` sides of each row.

**Important JOIN note (fix applied 2026-02-19):** `team_players` must be scoped to the target season via a subquery to avoid cross-joins when a player has been on teams across multiple seasons:
```sql
LEFT JOIN team_players tp
  ON tp.player_id = p.id
  AND tp.team_id IN (SELECT id FROM teams WHERE season_id = target_season_id)
LEFT JOIN teams t ON t.id = tp.team_id
```
The previous (buggy) approach either joined all `team_players` rows first (causing wrong season's team to be picked by `DISTINCT ON`) or joined all season teams first without a player filter (causing a cross-join where every player got every team). The subquery ensures only the player's team for this specific season is matched.

**Usage (mobile — direct RPC):**
```ts
const { data, error } = await supabase.rpc('get_player_leaderboard', {
  season_id_param: seasonId  // or omit for active season
});
```

**Used by:** Mobile `LeaderboardScreen.js` (direct RPC). Web uses `leaderboardService.getPlayerLeaderboard()` which queries tables directly and is not affected by this function.

### `refresh_leaderboard()`

**Returns:** Success status  
**Description:** Refreshes materialized views used for leaderboard data.

### `update_player_match_totals(p_player_match_id, p_gross_score, p_net_score, p_opponent_gross_score, p_opponent_net_score, p_points, p_opponent_points)`

**Security:** SECURITY DEFINER  
**Parameters:**
- `p_player_match_id` (uuid): The `player_matches.id` row to update
- `p_gross_score` (integer): Player gross score total
- `p_net_score` (integer): Player net score total
- `p_opponent_gross_score` (integer): Opponent gross score total
- `p_opponent_net_score` (integer): Opponent net score total
- `p_points` (numeric): Points earned by player
- `p_opponent_points` (numeric): Points earned by opponent

**Returns:** json `{ success: boolean, error?: text }`

**Description:** Updates a single `player_matches` row with final scores and points. Uses SECURITY DEFINER to bypass RLS restrictions that prevent direct updates. Called from admin score entry after hole scores are saved.

**Season scoring:** clients always send classic points (hole points + 3 for low net, 1.5 each on a tie). In `nine_and_nine` seasons the function removes that bonus (`nine_and_nine_hole_points`) and an absent opponent is worth `scoring.noShowMatchPoints` (5) instead of 8 (`match_absent_points`, also used by `mark_player_absent`). Clients must not strip the bonus themselves, or it comes off twice.

**Usage (Supabase JS):**
```ts
const { data, error } = await supabase.rpc('update_player_match_totals', {
  p_player_match_id: 'uuid',
  p_gross_score: 42,
  p_net_score: 38,
  p_opponent_gross_score: 44,
  p_opponent_net_score: 40,
  p_points: 7.5,
  p_opponent_points: 4.5
});
```

**Used by:** `matchesService.updatePlayerMatchTotals()` → called from `AdminScoreEntry.tsx`.

## Views

### `team_leaderboard_view`

**Type:** Database View  
**Description:** Calculates team season standings using the "best 4 of 6" scoring rule from `player_matches.points`. Correctly assigns points to home/away teams by checking `team_players` membership for each match's `home_team_id` and `away_team_id`.

**Columns:**
- `season_id` uuid
- `team_id` uuid
- `team_name` text
- `total_points` numeric — sum of best-4-of-6 player points across all completed matches
- `matches_won` bigint — matches where team's best-4 score exceeded opponent's
- `matches_played` bigint
- `rank` bigint — ranked by `total_points DESC` within season

**Key logic:**
1. For each `player_matches` row, uses `EXISTS (SELECT 1 FROM team_players WHERE player_id = pm.player_id AND team_id = m.home_team_id)` to determine which team `pm.points` belongs to
2. `pm.opponent_points` go to the other team
3. Only includes rows where `player_id` is confirmed on one of the two match teams (WHERE guard)
4. Takes best 4 scores per team per match via `ROW_NUMBER() OVER (PARTITION BY match_id, team_id ORDER BY points DESC)`

**Used by:** Web `leaderboardService.getTeamLeaderboard()` and mobile `LeaderboardScreen.js` Teams tab.

**Migration file:** `fix_team_leaderboard_view.sql` (run in Supabase SQL editor)

## Tournament Functions

### `get_tournament_by_id(p_tournament_id uuid)`

**Returns:** Tournament information  
**Description:** Returns detailed tournament information.

### `get_tournament_players(p_tournament_id uuid)`

**Returns:** TABLE of tournament participants  
**Description:** Returns all players participating in a tournament.

### `get_tournament_rounds(p_tournament_id uuid)`

**Returns:** TABLE of tournament rounds  
**Description:** Returns all rounds for a tournament.

### `update_tournament_round(...)`

**Description:** Updates tournament round information and scores.

## Course Data Functions

### `get_course_holes(p_course_id uuid, p_tee_id uuid)`

**Returns:** TABLE of hole information  
**Description:** Returns hole-by-hole data for a specific course and tee combination.

## Import/Export Functions

### `debug_import_course_with_tees(...)`

**Parameters:**
- `p_course_name` (text): Course name
- `p_city` (text, optional): City
- `p_state` (text, optional): State
- `p_country` (text, optional): Country
- `p_tees` (jsonb): Tee and hole data

**Returns:** jsonb with import results  
**Description:** Debug function for importing course data with comprehensive logging.

### `import_team_season_recap_csv(p_season_id uuid, p_csv text, p_overwrite boolean default false, p_skip_unknown boolean default false)`

**Returns:** json `{ inserted: int, updated: int, unknown_teams: text[] }`

**Description:** Imports historical team season recap snapshots from a simplified CSV and upserts into `public.team_season_recap`, then recalculates `final_rank` for the season using the current ranking logic (total_points desc, matches_won desc, points_for desc).

- CSV header is required. Supported columns:
  - Required: `team_name`, `total_points`, `matches_won`
  - Optional: `matches_played`
- Simple CSV only (no quoted fields with commas). Empty lines are skipped.
- Team is resolved by name within the season (case-insensitive).
  - If a team name is not found: by default, the function raises an error listing unknown teams. If `p_skip_unknown = true`, unknown teams are ignored and returned in `unknown_teams`.
- `roster` is captured from current `team_players` for each team at import time.
- `average_points` is computed as `total_points / matches_played` when `matches_played > 0`.
- `points_for` and `points_against` are left null by the importer (can be recomputed elsewhere if needed).
- When `p_overwrite = true`, existing recap rows for the season are cleared before import.

**Usage (Supabase JS):**
```ts
const { data, error } = await supabase.rpc('import_team_season_recap_csv' as any, {
  p_season_id: '00000000-0000-0000-0000-000000000000',
  p_csv: `team_name,total_points,matches_won,matches_played\nTeam 1,120,8,12\nTeam 2,118,9,12`,
  p_overwrite: true,
  p_skip_unknown: false
});
```

**Security:**
- SECURITY DEFINER and execution granted to `service_role` only by default.

**Notes:**
- Intended for one-time or bulk backfill of historical seasons from admin tooling.
- After import, teams are re-ranked per the season using the defined ordering.

## Draft System Functions

The draft system uses secure RPC functions for team creation via snake draft. All write operations require admin privileges.

### `set_active_players(p_player_ids uuid[])`

**Parameters:**
- `p_player_ids` (uuid[]): Array of player IDs to activate

**Returns:** json `{success: boolean, activated_count?: number, error?: string}`  
**Description:** Sets the specified players as active for the current season.

- Marks players in the array as `is_active = true`
- Marks all other players as `is_active = false`
- Used before draft initialization to define eligible player pool
- **Security:** Admin-only operation via SECURITY DEFINER

**Usage:**
```ts
const { data, error } = await supabase.rpc('set_active_players' as any, {
  p_player_ids: ['uuid1', 'uuid2', 'uuid3']
});
```

### `schedule_draft(p_season_id uuid, p_team_count integer, p_draft_date timestamptz)`

**Parameters:**
- `p_season_id` (uuid): Season to schedule draft for
- `p_team_count` (integer): Number of teams (8, 12, or 16)
- `p_draft_date` (timestamptz): When draft is scheduled to start

**Returns:** json `{success: boolean, draft_id?: uuid, error?: string}`  
**Description:** Creates a complete draft setup with teams, captains, and player pool.

**Process:**
1. Creates draft record with status 'scheduled'
2. Creates teams with leading zero names ("Team 01", "Team 02", etc.)
3. Selects lowest handicap active players as captains (team_count players)
4. Assigns captains to teams (Position 1) and creates draft_pick records
5. Creates draft pool with remaining active players:
   - Takes first (team_count × 6) - team_count active players by handicap
   - Assigns to positions 2-6 (team_count players per position)
   - Pool players have team_id = NULL until drafted
6. Sets up complete snake draft order for all positions

**Player Distribution (12-team example):**
- Position 1: 12 captains (assigned to teams)
- Position 2: 12 players (in draft pool)
- Position 3: 12 players (in draft pool)
- Position 4: 12 players (in draft pool)
- Position 5: 12 players (in draft pool)
- Position 6: 12 players (in draft pool)

**Security:** Admin-only operation via SECURITY DEFINER

**Usage:**
```ts
const { data, error } = await supabase.rpc('schedule_draft' as any, {
  p_season_id: 'season-uuid',
  p_team_count: 12,
  p_draft_date: new Date()
});
```

### `schedule_draft_with_champion(p_season_id uuid, p_team_count integer, p_draft_date timestamptz, p_champion_players jsonb)`

**Parameters:**
- `p_season_id` (uuid): Season to schedule draft for
- `p_team_count` (integer): TOTAL number of teams including the defending champion team (e.g., 18)
- `p_draft_date` (timestamptz): When draft is scheduled to start
- `p_champion_players` (jsonb): Array of 6 champion players, format: `[{position_bucket: 1, player_id: "uuid"}, ...]`

**Returns:** json `{success: boolean, draft_id?: uuid, error?: string}`  
**Description:** Creates a draft with a pre-assigned "Defending Champions" team. The 6 champion players are excluded from the pool, and the remaining active players are distributed into equal position groups for the other (N-1) teams.

**Process:**
1. Validates that exactly 6 champion players are provided
2. Creates draft record with `team_count = p_team_count - 1` (so snake draft cycles only non-champion teams)
3. Creates (N-1) numbered regular teams ("01", "02", etc.)
4. Assigns captains (position 1) to regular teams from lowest handicap non-champion players
5. Creates draft pool (positions 2-6) with remaining non-champion players, distributed equally per position
6. Creates "Defending Champions" team LAST (highest created_at → beyond snake range)
7. Pre-fills all 6 champion positions with the specified players (marked as picked)

**Champion Team Design:**
- Created after all regular teams so it has the highest `created_at` timestamp
- Team index = `p_team_count - 1` (e.g., index 17 for 18 teams)
- Snake draft cycles `0..(p_team_count - 2)`, never reaching the champion team
- All 6 positions pre-filled; team does not participate in the draft

**Player Distribution (18-team example with champions):**
- Champion team: 6 pre-assigned players (positions 1-6)
- Regular teams (17 total): Draft from pool of remaining active players
  - Position 1: 17 captains (pre-assigned to teams)
  - Position 2-6: 17 players each (in draft pool)

**Security:** Admin-only operation via SECURITY DEFINER

**Usage:**
```ts
const championPlayers = [
  { position_bucket: 1, player_id: 'captain-uuid' },
  { position_bucket: 2, player_id: 'player2-uuid' },
  { position_bucket: 3, player_id: 'player3-uuid' },
  { position_bucket: 4, player_id: 'player4-uuid' },
  { position_bucket: 5, player_id: 'player5-uuid' },
  { position_bucket: 6, player_id: 'player6-uuid' },
];

const { data, error } = await supabase.rpc('schedule_draft_with_champion' as any, {
  p_season_id: 'season-uuid',
  p_team_count: 18,
  p_draft_date: new Date().toISOString(),
  p_champion_players: JSON.stringify(championPlayers)
});
```

### `initialize_draft(p_season_id uuid, p_team_count integer)`

**Parameters:**
- `p_season_id` (uuid): Season to start draft for
- `p_team_count` (integer): Number of teams (required but not used)

**Returns:** json `{success: boolean, draft_id?: uuid, error?: string}`  
**Description:** Starts a scheduled draft by changing status from 'scheduled' to 'in_progress'.

**Process:**
1. Finds existing draft for the season (status not 'cancelled' or 'completed')
2. Validates draft is not already 'in_progress' or 'completed'
3. Updates draft status to 'in_progress'
4. Allows admin to start draft regardless of scheduled time

**Security:** Admin-only operation via SECURITY DEFINER

**Usage:**
```ts
const { data, error } = await supabase.rpc('initialize_draft' as any, {
  p_season_id: 'season-uuid',
  p_team_count: 12
});
```

### `randomize_team_order(p_season_id uuid)`

**Parameters:**
- `p_season_id` (uuid): Season to randomize team order for

**Returns:** json `{success: boolean, team_count?: integer, error?: string}`  
**Description:** Randomizes draft order before starting by reordering team `created_at` and renaming regular teams.

**Process:**
1. Validates the latest draft for the season is still `scheduled`
2. Detects champion-mode drafts (`total teams = draft.team_count + 1`)
3. Randomizes non-champion teams and updates their names to the captain's last name (position bucket 1)
4. Falls back to `Captain TBD` if a captain name is unavailable
5. Updates `teams.created_at` in randomized sequence so snake draft order actually changes
6. Keeps the locked champion team in the last draft-order slot when champion mode is active

**Security:** Admin-only operation via SECURITY DEFINER

**Usage:**
```ts
const { data, error } = await supabase.rpc('randomize_team_order' as any, {
  p_season_id: 'season-uuid'
});
```

---

## 📋 TODO: Draft Management Functions (Future Development)

**Functions needed for managing drafts before they start:**

### `add_player_to_draft_pool(p_draft_id uuid, p_player_id uuid)`
- Add additional players to the draft pool
- Rebalance position assignments if needed
- Update draft order accordingly

### `remove_player_from_draft_pool(p_draft_id uuid, p_player_id uuid)`
- Remove players from the draft pool
- Fill gaps with next eligible players
- Maintain position balance

### `adjust_draft_position(p_draft_id uuid, p_player_id uuid, p_new_position integer)`
- Change a player's assigned position (2-6)
- Rebalance other positions if needed
- Update draft order for affected positions

### `rebalance_draft_positions(p_draft_id uuid)`
- Automatically balance players across positions 2-6
- Ensure equal players per position
- Optimize for handicap distribution

### `update_draft_order(p_draft_id uuid, p_team_order uuid[])`
- Manually set draft order for teams
- Useful for custom draft formats
- Recalculate snake draft accordingly

---

**Legacy Documentation (Deprecated):**

### `make_draft_pick(p_draft_id uuid, p_team_id uuid, p_player_id uuid, p_picked_by uuid)`

**Parameters:**
- `p_draft_id` (uuid): Draft session ID
- `p_team_id` (uuid): Team making the pick
- `p_player_id` (uuid): Player being drafted
- `p_picked_by` (uuid): Auth user making the pick

**Returns:** json `{success: boolean, draft_completed?: boolean, error?: string}`  
**Description:** Records a draft pick and advances the draft state.

**Process:**
1. Validates draft is 'in_progress'
2. Validates player hasn't been picked already
3. Validates it's the correct team's turn
4. Creates draft_pick record
5. Assigns player to team via team_players
6. Advances current_pick_index and updates snake_direction
7. If round complete, advances to next round
8. If all rounds complete, sets draft status to 'completed'

**Security:** Admin-only operation via SECURITY DEFINER

**Usage:**
```ts
const { data, error } = await supabase.rpc('make_draft_pick' as any, {
  p_draft_id: 'draft-uuid',
  p_team_id: 'team-uuid',
  p_player_id: 'player-uuid',
  p_picked_by: 'auth-user-uuid'
});
```

### `get_available_draft_players(p_current_round integer, p_draft_id uuid, p_team_id uuid)`

**Parameters:**
- `p_current_round` (integer): Current round number (optional, not used in filtering)
- `p_draft_id` (uuid): Draft session ID
- `p_team_id` (uuid): Optional team ID to filter players by team needs

**Returns:** TABLE of available players with handicap_index and position info  
**Description:** Returns players available for drafting from the draft pool.

- Returns players with `team_id = NULL` (in draft pool, not assigned to teams)
- Returns players with `picked_at = NULL` (not yet drafted)
- Excludes captains (position_bucket = 1) who are already assigned to teams
- Shows positions 2-6 (actual available players)
- If `p_team_id` provided, filters to show only positions that team still needs
- Orders by position_bucket, then handicap_index, then name
- **Security:** Accessible to all authenticated users

**Player Pool Structure:**
- Position 1: Captains (already assigned to teams, not available)
- Position 2: Available players (12 per position in 12-team draft)
- Position 3: Available players (12 per position in 12-team draft)
- Position 4: Available players (12 per position in 12-team draft)
- Position 5: Available players (12 per position in 12-team draft)
- Position 6: Available players (12 per position in 12-team draft)

**Team Filtering:**
- When `p_team_id` is NULL: Shows all available players (for admins/observers)
- When `p_team_id` is provided: Shows only players for positions team still needs

**Usage:**
```ts
// Get all available players (for admins/observers)
const { data, error } = await supabase.rpc('get_available_draft_players' as any, {
  p_current_round: 2,  // Optional parameter
  p_draft_id: 'draft-uuid'
});

// Get players for specific team's needs (for captains)
const { data, error } = await supabase.rpc('get_available_draft_players' as any, {
  p_current_round: 2,  // Optional parameter
  p_draft_id: 'draft-uuid',
  p_team_id: 'team-uuid'  // Filter by team needs
});
```

## Utility Functions

### `is_player_admin(p_player_id uuid)`

**Returns:** boolean  
**Description:** Checks if a player has admin privileges.

### `current_player_id()`

**Returns:** uuid  
**Description:** Helper that maps the current authenticated Supabase user (`auth.uid()`) to the corresponding `players.id` via `player_auth_mappings`. This is used by RLS policies to scope access to the current player.

**SQL Definition:**
```sql
CREATE OR REPLACE FUNCTION public.current_player_id()
RETURNS uuid
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT pam.player_id
  FROM public.player_auth_mappings pam
  WHERE pam.auth_user_id = auth.uid()
  LIMIT 1
$$;
```

**Notes:**
- Returns NULL when the signed-in user is not linked in `player_auth_mappings`.

## Usage Notes

1. **RPC Access**: Most functions are accessible via Supabase RPC calls due to Row Level Security
2. **Error Handling**: Functions include comprehensive error handling and return structured results
3. **Performance**: Functions are optimized for the specific use cases in the SAPS Golf App
4. **Security**: All functions respect Row Level Security policies and user permissions
5. **Draft System**: Draft operations require admin privileges and use SECURITY DEFINER functions

### `get_nine_and_nine_division_board(p_season_id, p_week_number)`

**Security:** SECURITY DEFINER (hole scores are behind RLS); executable by `authenticated`.

**Returns:** one row per player in the week's non-playoff matches: `division` (match position), `player_id`, `player_name`, `team_name`, `status` (`not_started`, `playing`, `finished`, `solo`, `forfeit`), `thru`, `gross`, `handicap`, `net` (gross minus the player's own handicap strokes on the holes played), `par_thru`, `net_to_par`, and, once the week is finalized, `division_place`, `division_points`, `weekly_score`, `finalized`.

**Description:** Live 9 and 9 division board. Strokes follow the app's order for the player's own handicap (front nine: odd SIs first, back nine: even first; above 9, one per hole plus the lowest SIs). After 9 holes `net` equals the stored net score. Clients rank each division by `net_to_par`. Used by the leaderboard "This Week" tab (web and mobile).

### `snapshot_season_end_indexes(p_season_id)` / `season_close_date(p_season_id)`

**Security:** SECURITY DEFINER, admin only (`snapshot_…`); executable by `authenticated`.

**Description:** Season-end index snapshots (#191). `season_close_date` is the later of `seasons.end_date` and the season's last tournament `end_date`. `snapshot_season_end_indexes` writes one `player_index_history` row per player in `player_season_recap` with `source = 'season_end'`, `week_number = 0`, `recorded_at` = the close date and the index from `compute_player_combined_index_as_of` at that date (current index if the player has no counted rounds). Existing season-end rows are never changed; a re-run skips them and returns the number written. `finalize_season_complete` calls it after the recap and sets `player_season_recap.ending_index` to the snapshot. Index trend charts exclude `season_end` rows.
