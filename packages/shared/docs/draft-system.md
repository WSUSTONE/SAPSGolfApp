# Draft System Documentation

## Overview

The draft system enables snake-draft team creation for each season. It uses the existing `players.active` column to track which players are eligible for the current season's draft.

## Database Schema

### Tables Created

#### `drafts`
Tracks draft sessions for each season.

| Column | Type | Description |
|--------|------|-------------|
| id | UUID | Primary key |
| season_id | UUID | Foreign key to seasons (unique) |
| team_count | INTEGER | Number of teams (8, 12, or 16) |
| status | TEXT | 'setup', 'in_progress', 'completed', 'cancelled' |
| current_round | INTEGER | Current draft round (1-6) |
| current_pick_index | INTEGER | Current pick position in round (0-based) |
| snake_direction | TEXT | 'forward' or 'reverse' |
| created_at | TIMESTAMPTZ | Creation timestamp |
| updated_at | TIMESTAMPTZ | Last update timestamp |

**RLS Policies:**
- `Allow authenticated users to view drafts` - All authenticated users can SELECT
- `Allow service_role to manage drafts` - Service role has full access (used by RPC functions)

#### `draft_picks`
Records each individual draft pick.

| Column | Type | Description |
|--------|------|-------------|
| id | UUID | Primary key |
| draft_id | UUID | Foreign key to drafts |
| team_id | UUID | Foreign key to teams |
| player_id | UUID | Foreign key to players |
| round_number | INTEGER | Which round (1-6) |
| pick_number | INTEGER | Pick number within round |
| position_bucket | INTEGER | Skill bucket (1-6) |
| picked_at | TIMESTAMPTZ | When pick was made |
| picked_by | UUID | Auth user who made pick |

**RLS Policies:**
- `Allow authenticated users to view draft_picks` - All authenticated users can SELECT
- `Allow service_role to manage draft_picks` - Service role has full access (used by RPC functions)

## Draft Flow

### 1. Player Activation
Admins select which players are active for the current season. Since only one season can be active at a time, this uses the `players.active` column.

**Service Method**: `draftService.setActivePlayers(playerIds)`

### 2. Draft Initialization
Creates teams and randomly assigns captains (top players by handicap index).

**Process**:
1. Validates team count (8, 12, or 16)
2. Checks sufficient active players (team_count × 6)
3. Creates teams with default names ("Team 1", "Team 2", etc.)
4. Takes top `team_count` players by handicap_index
5. Randomly assigns them as captains (Position 1)
6. Sets draft status to 'in_progress'

**Service Method**: `draftService.initializeDraft(seasonId, teamCount)`
**RPC Function**: `initialize_draft(p_season_id, p_team_count)`

### 3. Snake Draft
Teams pick players in snake draft order through 6 rounds.

**Round Structure**:
- **Round 1**: Captains (automatically assigned)
- **Round 2**: Forward order (Team 1 → Team 16)
- **Round 3**: Reverse order (Team 16 → Team 1)
- **Round 4**: Forward order
- **Round 5**: Reverse order
- **Round 6**: Forward order

**Player Positions** (for 16 teams):
- Position 1: Players 1-16 (captains)
- Position 2: Players 17-32
- Position 3: Players 33-48
- Position 4: Players 49-64
- Position 5: Players 65-80
- Position 6: Players 81-96

**Service Method**: `draftService.makeDraftPick(draftId, teamId, playerId, pickedBy)`
**RPC Function**: `make_draft_pick(p_draft_id, p_team_id, p_player_id, p_picked_by)`

### 4. Draft Completion
When all 6 rounds are complete, the draft status changes to 'completed' and all teams are fully formed.

## Service Layer

### DraftService Methods

```typescript
// Player Management
setActivePlayers(playerIds: string[]): Promise<Result>
getActivePlayers(): Promise<Result<Player[]>>
getAllPlayers(): Promise<Result<Player[]>>

// Draft Management
initializeDraft(seasonId: string, teamCount: 8|12|16): Promise<Result>
getDraftState(draftId: string): Promise<Result<DraftState>>
makeDraftPick(draftId, teamId, playerId, pickedBy): Promise<Result>
getDraftBySeasonId(seasonId: string): Promise<Result<Draft>>
cancelDraft(draftId: string): Promise<Result>
```

### DraftState Interface

```typescript
interface DraftState {
  draft: Draft;
  teams: Array<{
    id: string;
    name: string;
    picks: DraftPick[];
  }>;
  available_players: AvailableDraftPlayer[];
  current_team?: {
    id: string;
    name: string;
  };
}
```

## UI Components (To Be Built)

### 1. Season Management Enhancements
- **Player Activation Dialog**: Select which players are active
- **Setup Draft Button**: Initialize draft for the season
- **Manual Team Creation**: Override to manually create teams

### 2. Draft Page (`/admin/draft/:draftId`)
- **Draft Board**: Shows all teams and their picks
- **Available Players Panel**: Lists players in current bucket
- **Current Pick Indicator**: Highlights whose turn
- **Pick Button**: Make selection
- **Draft History**: Shows completed picks in order

### 3. Teams Area Integration
- **Start Draft Button**: Navigate to draft page
- **Draft Status Badge**: Show if draft in progress/completed

## Admin Workflow

### Complete Season Setup Process:

1. **Create Season**
   - Admin creates new season in Season Management
   - Sets season as active

2. **Activate Players**
   - Admin opens Player Activation dialog
   - Selects players for this season (minimum 48, 72, or 96 based on team count)
   - Saves selection

3. **Initialize Draft**
   - Admin clicks "Setup Draft" button
   - Selects team count (8, 12, or 16)
   - System creates teams and assigns captains randomly
   - Redirects to draft page

4. **Conduct Draft**
   - Teams take turns picking players in snake order
   - Each pick is recorded in real-time
   - Draft board updates automatically
   - After 6 rounds, draft completes

5. **Season Ready**
   - All teams fully formed
   - Ready to schedule matches

## RPC Functions

The draft system uses RPC functions for secure data operations:

### `set_active_players(p_player_ids UUID[])`
Activates specified players for the current season.
- **Returns**: `{success: boolean, activated_count?: number, error?: string}`
- **Security**: Admin-only operation
- **Usage**: Called before initializing a draft

### `initialize_draft(p_season_id UUID, p_team_count INTEGER)`
Initializes a new draft for a season.
- **Parameters**: season_id, team_count (8, 12, or 16)
- **Returns**: `{success: boolean, draft_id?: UUID, error?: string}`
- **Process**: Creates teams, assigns captains, sets up draft structure
- **Security**: Admin-only operation

### `make_draft_pick(p_draft_id UUID, p_team_id UUID, p_player_id UUID, p_picked_by UUID)`
Records a draft pick and advances the draft.
- **Parameters**: draft_id, team_id, player_id, picked_by (auth user)
- **Returns**: `{success: boolean, draft_completed?: boolean, error?: string}`
- **Process**: Validates pick, records to draft_picks, advances draft state
- **Security**: Admin-only operation

### `get_available_draft_players(p_draft_id UUID, p_round_number INTEGER)`
Returns available players for current draft round.
- **Parameters**: draft_id, round_number
- **Returns**: Array of available players in current skill bucket
- **Security**: All authenticated users can call

## Migration Files

- **Draft System Migration** (needs to be created): `20251003_create_draft_system.sql`
- **RLS Policies Migration**: `20251004000000_add_drafts_rls_policies.sql` ✅ Created & Deployed

## Implementation Status

### ✅ Completed & Deployed
- Draft database schema defined
- RLS policies created and deployed to Supabase for drafts and draft_picks tables
- DraftService TypeScript implementation with `.limit(1)` error handling
- SeasonManagement UI integration for draft initialization
- Error handling for draft status queries
- 406 errors resolved - drafts table now accessible to authenticated users

### 🔄 In Progress
- Draft UI components (draft board, player selection)
- Real-time draft updates

### ⏳ Todo
- Complete admin draft page implementation
- Player activation UI
- Draft history and audit views
- Test complete draft flow

## Notes

- Only one season can be active at a time
- Active players are always for the currently active season
- Captains are randomly assigned from the best players
- Snake draft ensures balanced team formation
- All picks are audited with timestamps and user IDs
- Row Level Security (RLS) is enabled on draft tables
- Draft data is read-only for regular users (managed via RPC functions)

## Technical Considerations

### Data Access Pattern
Due to RLS policies, the draft system follows this pattern:
- **Read Operations**: Direct Supabase queries allowed for authenticated users
- **Write Operations**: Must use RPC functions (have SECURITY DEFINER privilege)
- **Admin Operations**: Use RPC functions to bypass RLS and enforce admin-only logic

### Error Handling
The DraftService handles common scenarios:
- **406 Errors**: RLS blocking access (resolved by RLS policies)
- **PGRST116 Errors**: Multiple/no rows returned (uses `.limit(1)` instead of `.single()`)
- **Missing Data**: Graceful degradation with appropriate error messages
