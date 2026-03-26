# Missing Database Functions to Document

Based on migration files, these functions need to be added to db-functions.md:

## New Functions (Not Yet Documented)

### `admin_clear_historical_tournament_scores()`

**Parameters:** None  
**Returns:** jsonb  
**Usage:** `SELECT * FROM admin_clear_historical_tournament_scores();`  
**Description:** Admin helper to clear all historical tournament scores for re-import.

### `admin_delete_season_tee_mapping(p_season_id uuid, p_course_id uuid, p_position_group integer)`

**Parameters:** 
- p_season_id: Season UUID
- p_course_id: Course UUID  
- p_position_group: Position group (1 or 2)

**Returns:** boolean  
**Usage:** Season tee mapping management  
**Description:** Delete a season tee mapping for specific course and position group.

### `admin_upsert_season_tee_mapping(p_season_id uuid, p_course_id uuid, p_position_group integer, p_tee_id uuid)`

**Parameters:**
- p_season_id: Season UUID
- p_course_id: Course UUID
- p_position_group: Position group (1=positions 1-3, 2=positions 4-6)
- p_tee_id: Tee UUID

**Returns:** uuid (mapping ID)  
**Usage:** Season tee mapping management  
**Description:** Create or update season tee mapping for position groups.

### `compute_player_tournament_index(p_player_id uuid, p_season_id uuid)`

**Parameters:**
- p_player_id: Player UUID
- p_season_id: Season UUID

**Returns:** numeric  
**Description:** Calculate tournament index for a player in a season from tournament differentials.

### `create_banner_message(p_message text, p_is_active boolean)`

**Parameters:**
- p_message: Banner message text
- p_is_active: Whether banner is active

**Returns:** uuid  
**Description:** Create a new banner message.

### `delete_season(p_season_id uuid)`

**Parameters:** p_season_id: Season UUID  
**Returns:** jsonb  
**Description:** Delete a season and all related data.

### `get_player_9h_differentials(p_player_id uuid, p_season_id uuid)`

**Parameters:**
- p_player_id: Player UUID
- p_season_id: Season UUID

**Returns:** TABLE with 9-hole differentials  
**Description:** Get 9-hole differentials for a player in a season.

### `get_player_handicap_card(p_player_id uuid)`

**Parameters:** p_player_id: Player UUID  
**Returns:** TABLE with match play handicap data  
**Description:** Get match play handicap card showing last 20 rounds with differentials.

### `get_player_index_breakdown(p_player_id uuid)`

**Parameters:** p_player_id: Player UUID  
**Returns:** jsonb  
**Description:** Get detailed breakdown of player's handicap index components.

### `get_player_last_20_gross(p_player_id uuid)`

**Parameters:** p_player_id: Player UUID  
**Returns:** TABLE with last 20 gross scores  
**Description:** Get player's last 20 gross scores for match play handicap calculation.

### `get_player_tee_for_match(p_player_id uuid, p_season_id uuid, p_course_id uuid, p_position integer)`

**Parameters:**
- p_player_id: Player UUID
- p_season_id: Season UUID
- p_course_id: Course UUID
- p_position: Player position (1-6)

**Returns:** uuid (tee_id)  
**Description:** Get the appropriate tee for a player in a match using season mappings.

### `get_player_tournament_differentials(p_player_id uuid, p_season_id uuid)`

**Parameters:**
- p_player_id: Player UUID
- p_season_id: Season UUID

**Returns:** TABLE with tournament differentials  
**Description:** Get tournament differentials for a player in a season.

### `get_player_tournament_handicap_card(p_player_id uuid, p_season_id uuid)`

**Parameters:**
- p_player_id: Player UUID
- p_season_id: Season UUID (optional)

**Returns:** TABLE with tournament handicap card data  
**Description:** Get tournament handicap card showing rounds with differentials and best-N highlighting.

### `get_season_tee_mappings(p_season_id uuid)`

**Parameters:** p_season_id: Season UUID  
**Returns:** TABLE with season tee mappings  
**Description:** Get all tee mappings for a season.

### `import_historical_tournament_9h_score(p_player_name text, p_round_number integer, p_course_nickname text, p_gross_score integer, p_rating numeric, p_slope integer)`

**Parameters:** Historical tournament score data  
**Returns:** jsonb  
**Description:** Import a single historical tournament 9-hole score.

### `import_historical_tournament_9h_scores_batch(p_scores jsonb)`

**Parameters:** p_scores: JSON array of score objects  
**Returns:** jsonb  
**Description:** Batch import historical tournament 9-hole scores.

### `import_historical_tournament_9h_scores_by_id_batch(p_scores jsonb)`

**Parameters:** p_scores: JSON array with player IDs  
**Returns:** jsonb  
**Description:** Batch import historical scores using player IDs instead of names.

### `import_historical_tournament_score(p_tournament_name text, p_tournament_date date, p_season_name text, p_player_name text, p_tee_name text, p_handicap numeric, p_gross_score integer, p_net_score integer)`

**Parameters:** Historical tournament score data  
**Returns:** jsonb  
**Description:** Import a single historical tournament score.

### `import_historical_tournament_scores_batch(p_scores jsonb)`

**Parameters:** p_scores: JSON array of score objects  
**Returns:** jsonb  
**Description:** Batch import historical tournament scores.

### `populate_player_matches_for_match(p_match_id uuid, p_first_tee_time time, p_tee_time_gap_minutes integer)`

**Parameters:**
- p_match_id: Match UUID
- p_first_tee_time: First tee time (optional)
- p_tee_time_gap_minutes: Minutes between tee times (default 8)

**Returns:** json  
**Description:** Populate player matches for a specific match using flexible tee mappings.

### `populate_player_matches_for_week(p_season_id uuid, p_week_number integer, p_first_tee_time time, p_tee_time_gap_minutes integer)`

**Parameters:**
- p_season_id: Season UUID
- p_week_number: Week number
- p_first_tee_time: First tee time (optional)
- p_tee_time_gap_minutes: Minutes between tee times (default 8)

**Returns:** json  
**Description:** Populate player matches for all matches in a week.

### `recalculate_player_match_handicaps(p_match_id uuid)`

**Parameters:** p_match_id: Match UUID  
**Returns:** jsonb  
**Description:** Recalculate handicaps for players in a specific match.

### `start_week(p_season_id uuid, p_week_number integer)`

**Parameters:**
- p_season_id: Season UUID
- p_week_number: Week number

**Returns:** jsonb  
**Description:** Start a new week in a season.

### `trg_update_index_on_gross_set()`

**Type:** Trigger Function  
**Returns:** TRIGGER  
**Description:** Trigger to update player index when gross score is set.

### `trg_update_index_on_tournament_score()`

**Type:** Trigger Function  
**Returns:** TRIGGER  
**Description:** Trigger to update player index when tournament score is entered.

### `trg_upsert_tournament_round_result()`

**Type:** Trigger Function  
**Returns:** TRIGGER  
**Description:** Trigger to upsert tournament round results when scores change.

### `update_all_player_indexes()`

**Returns:** TABLE(player_id uuid, player_name text, new_index numeric, updated boolean)  
**Description:** Update handicap indexes for all players.

### `update_banner_message(p_banner_id uuid, p_message text, p_is_active boolean)`

**Parameters:**
- p_banner_id: Banner UUID
- p_message: Message text
- p_is_active: Active status

**Returns:** uuid  
**Description:** Update an existing banner message.

### `update_player_index_combined(p_player_id uuid)`

**Parameters:** p_player_id: Player UUID  
**Returns:** numeric  
**Description:** Update player's combined handicap index from match and tournament data.
