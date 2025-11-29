# Mobile App Tournament Features Implementation Plan

## Implementation Status: ✅ ALL PHASES COMPLETE

### Completed Features
- ✅ **Phase 1.1**: Tournament List Screen (`TournamentsScreen.js`)
- ✅ **Phase 1.2**: Tournament Details Screen (`TournamentDetailsScreen.js`)
- ✅ **Phase 2.1**: Horizontal Scorecard (`TournamentHorizontalView.js`)
- ✅ **Phase 2.2**: Vertical Scorecard (`TournamentHoleView.js`)
- ✅ **Phase 2.3**: Tournament Scorecard Screen (`TournamentScorecardScreen.js`)
- ✅ **Phase 3**: Dashboard Integration with Tournament Matches
- ✅ **Phase 4.1**: Tournament Leaderboard Component (`TournamentLeaderboard.js`)
- ✅ **Phase 4.2**: Leaderboard tab added to Tournament Details
- ✅ **Phase 5**: Navigation polish with active tournament badge
- ✅ **Navigation**: Routes added to `App.js`
- ✅ **Menu**: "🏆 Tournaments" with badge added to `GlobalMenu.js`

### Enhanced Features (Added Nov 2024)
- ✅ **Match Format Scoring**: Shamble, Scramble, Best Ball, Singles support
- ✅ **Player Names in Matches**: Shows player names instead of team names
- ✅ **Responsive Horizontal View**: Fits on rotated mobile screen (landscape)
- ✅ **View Toggle**: Header buttons to switch between Hole/Card views
- ✅ **Batch Score Saving**: Efficient single-call database saves
- ✅ **Real-time Updates**: Supabase subscriptions for live score updates
- ✅ **Offline Support**: Scores saved locally when offline, auto-sync on reconnect
- ✅ **Push Notifications**: Match reminders via expo-notifications

### Files Created/Modified
- `src/config/supabase.js` - Added `tournamentService` with all methods + caching + real-time
- `src/screens/TournamentsScreen.js` - Tournament list with search/filter
- `src/screens/TournamentDetailsScreen.js` - Details with tabs including Leaderboard
- `src/screens/TournamentScorecardScreen.js` - Match scorecard with offline/real-time
- `src/components/golf/TournamentCard.js` - Tournament summary card
- `src/components/golf/TournamentMatchCard.js` - Dashboard match card
- `src/components/golf/TournamentHoleView.js` - Hole-by-hole vertical view with match formats
- `src/components/golf/TournamentHorizontalView.js` - Responsive horizontal scorecard
- `src/components/golf/TournamentLeaderboard.js` - Tournament standings component
- `src/services/notificationService.js` - Push notification service
- `App.js` - Added routes + notification setup
- `src/components/ui/GlobalMenu.js` - Added menu item with active tournament badge
- `src/screens/DashboardScreen.js` - Added tournament matches section + notification scheduling

---

## Overview
This document outlines the plan for adding tournament features to the SAPS Golf mobile app. The mobile app currently focuses on regular season matches and needs to be extended to support tournament viewing, scorecards, and upcoming tournament matches.

## Current State Analysis

### Web App Tournament Features (Reference)
The web app has comprehensive tournament support including:
- **Tournament List** (`pages/Tournaments.tsx`) - Browse all tournaments with filtering
- **Tournament Details** (`pages/TournamentDetails.tsx`) - View tournament info, players, teams, rounds, schedule
- **Tournament Leaderboard** (`components/TournamentLeaderboard.tsx`) - Individual and team standings
- **Session Match Scorecard** (`pages/admin/SessionMatchScorecard.tsx`) - Horizontal hole-by-hole scoring for Team Cup matches
- **Upcoming Matches** (`components/player/UpcomingMatches.tsx`) - Player's scheduled matches

### Shared Package Resources (Reference Only)
The mobile app does **NOT** use shared package services directly. Instead, it uses:
- **Direct Supabase queries** for simple data fetching
- **RPC functions** for complex operations

However, the shared package types can be referenced for data structure understanding:
- `Tournament`, `TournamentPlayer`, `TournamentTeam`, `TournamentRound`
- `TournamentSession`, `TournamentSessionMatch`, `TournamentDaySchedule`
- `ScoringTypeLabels`, `ScoringTypeRequiresTeams`

### Mobile App Current State
- No tournament screens or components
- Dashboard shows regular season matches only
- Scoring screen exists for regular matches
- Uses `src/config/supabase.js` for all services:
  - Direct Supabase client queries
  - RPC function calls (e.g., `get_player_matches_by_id`, `get_draft_state`)
  - Service factory pattern for organizing services

---

## Implementation Plan

### Phase 1: Core Tournament Viewing (Priority: High)

#### 1.1 Tournament List Screen
**File:** `src/screens/TournamentsScreen.js`

**Features:**
- List all non-test tournaments
- Filter by status (Scheduled, In Progress, Completed)
- Search by tournament name
- Show tournament card with: name, dates, scoring type, course, status badge
- Navigate to tournament details on tap

**Dependencies:**
- Direct Supabase query: `supabase.from('tournaments').select(...)`
- Or new RPC function: `get_tournaments` (if needed for complex joins)

#### 1.2 Tournament Details Screen
**File:** `src/screens/TournamentDetailsScreen.js`

**Features:**
- Tournament header with name, status, dates, course
- Tab navigation:
  - **Overview** - Tournament summary, current standings preview
  - **Players** - List of participants with handicaps
  - **Teams** - Team rosters (for team tournaments)
  - **Schedule/Rounds** - Day/session breakdown or round list
- For Team Cup tournaments: Show match schedule with session groupings

**Dependencies:**
- Direct Supabase queries:
  - `supabase.from('tournaments').select('*, season:seasons(*), course:courses(*)').eq('id', id)`
  - `supabase.from('tournament_players').select('*, player:players(*)').eq('tournament_id', id)`
  - `supabase.from('tournament_teams').select('*').eq('tournament_id', id)`
  - `supabase.from('tournament_rounds').select('*').eq('tournament_id', id)`
- For Team Cup: `supabase.from('tournament_days').select('*, sessions:tournament_sessions(*)')`

---

### Phase 2: Tournament Scorecards (Priority: High)

#### 2.1 Horizontal Scorecard Component
**File:** `src/components/golf/HorizontalScorecard.js`

**Features:**
- Horizontal scrolling hole-by-hole view
- Shows holes 1-9 (Front) and 10-18 (Back) with totals
- Par row, yardage row (per tee)
- Player score rows with gross/net
- Stroke index indicators for handicap strokes
- Color coding: birdie (green), par (white), bogey (yellow), double+ (red)

**Props:**
```javascript
{
  courseHoles: CourseHole[],
  players: PlayerScore[],
  teeData: TeeInfo[],
  matchFormat: string,
  readOnly: boolean,
  onScoreChange?: (playerId, holeNumber, score) => void
}
```

#### 2.2 Vertical Scorecard Component
**File:** `src/components/golf/VerticalScorecard.js`

**Features:**
- Vertical list view (mobile-optimized)
- Each hole as a card/row
- Shows all players' scores for that hole
- Expandable hole details (par, yardage, stroke index)
- Running totals

**Use Cases:**
- Better for score entry on mobile
- Easier to see all players at once per hole

#### 2.3 Tournament Match Scorecard Screen
**File:** `src/screens/TournamentScorecardScreen.js`

**Features:**
- Load session match data
- Display both teams with players
- Toggle between horizontal/vertical view
- Show team net totals (for best ball/shamble formats)
- Read-only mode for viewing completed matches
- Edit mode for players in the match (or admin)

**Dependencies:**
- Direct Supabase queries:
  - `supabase.from('tournament_session_matches').select('*').eq('id', matchId)`
  - `supabase.from('course_data').select('*').eq('course_id', courseId)`
  - `supabase.from('tournament_hole_scores').select('*').eq('session_match_id', matchId)`
  - `supabase.from('tournament_player_match_scores').select('*').eq('session_match_id', matchId)`
- Handicap format logic can be implemented locally or via RPC

---

### Phase 3: Dashboard Integration (Priority: High)

#### 3.1 Update Dashboard - Upcoming Tournaments Section
**File:** `src/screens/DashboardScreen.js` (modify)

**Features:**
- New card: "Upcoming Tournaments"
- Show tournaments where player is registered
- Show next tournament match (if any)
- Quick navigation to tournament details

#### 3.2 Update Dashboard - Tournament Match Support
**Modifications:**
- Detect if upcoming match is a tournament match vs regular season match
- Route to appropriate scorecard screen
- Show tournament context (tournament name, session info)

---

### Phase 4: Tournament Leaderboard (Priority: Medium)

#### 4.1 Tournament Leaderboard Component
**File:** `src/components/golf/TournamentLeaderboard.js`

**Features:**
- Individual player standings
- Team standings (for team tournaments)
- Round-by-round scores
- Position with ordinal suffix (1st, 2nd, 3rd)
- Highlight current player

#### 4.2 Integration with Tournament Details
- Add leaderboard tab to TournamentDetailsScreen
- Real-time updates during in-progress tournaments

---

### Phase 5: Navigation & Polish (Priority: Medium)

#### 5.1 Navigation Updates
**File:** `src/navigation/AppNavigator.js` (modify)

**Add Routes:**
- `Tournaments` - Tournament list
- `TournamentDetails` - Tournament details with tabs
- `TournamentScorecard` - Session match scorecard

#### 5.2 Menu Integration
**File:** `src/components/GlobalMenu.js` or similar

**Add:**
- "Tournaments" menu item
- Badge for active tournaments

---

## Component Architecture

```
src/
├── screens/
│   ├── TournamentsScreen.js          # NEW - Tournament list
│   ├── TournamentDetailsScreen.js    # NEW - Tournament details
│   ├── TournamentScorecardScreen.js  # NEW - Match scorecard
│   └── DashboardScreen.js            # MODIFY - Add tournament section
│
├── components/
│   └── golf/
│       ├── HorizontalScorecard.js    # NEW - Horizontal hole view
│       ├── VerticalScorecard.js      # NEW - Vertical hole view
│       ├── TournamentLeaderboard.js  # NEW - Standings component
│       ├── TournamentCard.js         # NEW - Tournament list item
│       └── TournamentMatchCard.js    # NEW - Match preview card
│
└── navigation/
    └── AppNavigator.js               # MODIFY - Add routes
```

---

## Data Flow

### Tournament List
```
TournamentsScreen
  └── tournamentService.getTournaments() [in supabase.js]
      └── supabase.from('tournaments').select('*, season:seasons(id, name), course:courses(id, name)')
          └── Filter: .eq('is_test', false)
              └── Render TournamentCard for each
```

### Tournament Details
```
TournamentDetailsScreen
  ├── supabase.from('tournaments').select('*').eq('id', id).single()
  ├── supabase.from('tournament_players').select('*, player:players(*)').eq('tournament_id', id)
  ├── supabase.from('tournament_teams').select('*').eq('tournament_id', id)
  └── supabase.from('tournament_days').select('*, sessions:tournament_sessions(*)').eq('tournament_id', id)
      └── Render tabs with data
```

### Scorecard
```
TournamentScorecardScreen
  ├── supabase.from('tournament_session_matches').select('*').eq('id', matchId)
  ├── supabase.from('course_data').select('*').eq('course_id', courseId)
  ├── supabase.from('tournament_hole_scores').select('*').eq('session_match_id', matchId)
  └── supabase.from('tournament_player_match_scores').select('*').eq('session_match_id', matchId)
      └── Render HorizontalScorecard or VerticalScorecard
```

---

## Estimated Effort

| Phase | Description | Effort |
|-------|-------------|--------|
| 1.1 | Tournament List Screen | 4-6 hours |
| 1.2 | Tournament Details Screen | 6-8 hours |
| 2.1 | Horizontal Scorecard | 8-10 hours |
| 2.2 | Vertical Scorecard | 6-8 hours |
| 2.3 | Tournament Scorecard Screen | 4-6 hours |
| 3.1 | Dashboard - Tournaments Section | 2-3 hours |
| 3.2 | Dashboard - Tournament Match Support | 2-3 hours |
| 4.1 | Tournament Leaderboard | 4-6 hours |
| 4.2 | Leaderboard Integration | 2-3 hours |
| 5.1 | Navigation Updates | 1-2 hours |
| 5.2 | Menu Integration | 1-2 hours |

**Total Estimated: 40-57 hours**

---

## Implementation Order (Recommended)

1. **Phase 1.1** - Tournament List Screen (foundation)
2. **Phase 5.1** - Navigation Updates (enable routing)
3. **Phase 1.2** - Tournament Details Screen (core viewing)
4. **Phase 2.2** - Vertical Scorecard (mobile-first)
5. **Phase 2.3** - Tournament Scorecard Screen (connect scorecard)
6. **Phase 3.1** - Dashboard Tournaments Section
7. **Phase 2.1** - Horizontal Scorecard (enhanced view)
8. **Phase 3.2** - Dashboard Tournament Match Support
9. **Phase 4.1** - Tournament Leaderboard
10. **Phase 4.2** - Leaderboard Integration
11. **Phase 5.2** - Menu Integration

---

## New Services to Add (in supabase.js)

```javascript
// Mobile-only tournament service using direct Supabase queries
export const tournamentService = {
  async getTournaments() {
    const { data, error } = await supabase
      .from('tournaments')
      .select('*, season:seasons(id, name), course:courses(id, name)')
      .eq('is_test', false)
      .order('start_date', { ascending: false });
    return { data, error };
  },

  async getTournamentById(id) {
    const { data, error } = await supabase
      .from('tournaments')
      .select('*, season:seasons(*), course:courses(*)')
      .eq('id', id)
      .single();
    return { data, error };
  },

  async getTournamentPlayers(tournamentId) {
    const { data, error } = await supabase
      .from('tournament_players')
      .select('*, player:players(*)')
      .eq('tournament_id', tournamentId);
    return { data, error };
  },

  async getTournamentTeams(tournamentId) {
    const { data, error } = await supabase
      .from('tournament_teams')
      .select('*')
      .eq('tournament_id', tournamentId);
    return { data, error };
  },

  async getTournamentSchedule(tournamentId) {
    const { data, error } = await supabase
      .from('tournament_days')
      .select('*, sessions:tournament_sessions(*)')
      .eq('tournament_id', tournamentId)
      .order('day_number');
    return { data, error };
  },

  async getSessionMatches(sessionId) {
    const { data, error } = await supabase
      .from('tournament_session_matches')
      .select('*')
      .eq('tournament_session_id', sessionId)
      .order('sequence_number');
    return { data, error };
  },

  async getSessionMatchById(matchId) {
    const { data, error } = await supabase
      .from('tournament_session_matches')
      .select('*')
      .eq('id', matchId)
      .single();
    return { data, error };
  },

  async getMatchHoleScores(sessionMatchId) {
    const { data, error } = await supabase
      .from('tournament_hole_scores')
      .select('*')
      .eq('session_match_id', sessionMatchId);
    return { data, error };
  },

  async getMatchPlayerScores(sessionMatchId) {
    const { data, error } = await supabase
      .from('tournament_player_match_scores')
      .select('*')
      .eq('session_match_id', sessionMatchId);
    return { data, error };
  },

  async saveHoleScore(scoreData) {
    const { data, error } = await supabase
      .from('tournament_hole_scores')
      .upsert(scoreData, { onConflict: 'session_match_id,player_id,hole_number,is_team_score' });
    return { data, error };
  },

  async savePlayerMatchScore(scoreData) {
    const { data, error } = await supabase
      .from('tournament_player_match_scores')
      .upsert(scoreData, { onConflict: 'session_match_id,player_id' });
    return { data, error };
  },

  // Get player's tournament matches (for dashboard)
  async getPlayerTournamentMatches(playerId) {
    // This might need an RPC function for efficient querying
    const { data, error } = await supabase
      .from('tournament_players')
      .select(`
        *,
        tournament:tournaments(*)
      `)
      .eq('player_id', playerId)
      .eq('is_active', true);
    return { data, error };
  }
};

// Add to serviceFactory
serviceFactory.getTournamentService = () => tournamentService;
```

---

## Additional Considerations

### Offline Support
- Cache tournament data for offline viewing
- Queue score updates when offline
- Sync when connection restored

### Performance
- Lazy load tournament details tabs
- Paginate player/team lists for large tournaments
- Optimize scorecard rendering for 18 holes

### Admin Features (Limited Scope)
The mobile app has limited admin functions. For tournaments:
- Allow score entry for matches where user is a participant
- Allow admin-mode users to enter scores for any match
- No tournament creation/editing (web only)

### RPC Functions (May Need to Create)
If complex queries are needed, consider adding RPC functions:
- `get_player_tournament_matches(p_player_id)` - Get all tournament matches for a player
- `get_tournament_leaderboard(p_tournament_id)` - Calculate tournament standings
- `save_tournament_hole_scores(p_scores)` - Batch save hole scores

### Testing
- Test with various tournament types (individual, team, Team Cup)
- Test scorecard with different match formats (singles, best ball, shamble)
- Test with tournaments at different statuses

---

## Questions to Resolve

1. Should tournament matches appear in the main "Next Match" card on dashboard, or separate?
2. Do we need push notifications for tournament updates?
3. Should we support live scoring updates (real-time subscriptions)?
4. What's the priority for offline support?

---

## Next Steps

1. Review and approve this plan
2. Set up feature branch: `feature/mobile-tournament-support`
3. Begin with Phase 1.1 (Tournament List Screen)
4. Iterate based on feedback

