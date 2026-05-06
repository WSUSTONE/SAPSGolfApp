# TournamentForm Refactor Plan

## Objective
Split `TournamentForm.tsx` (1,573 lines) into focused, maintainable components and a types/constants module. No behavior changes — purely structural improvement.

## Context
Part of the admin tournament setup flow improvement (item 1 from tournament feature review). The form handles:
- Multi-step wizard (Basics → Configuration → Schedule)
- Individual vs Team vs Team Cup formats
- Complex state for tournament, team config, individual config, and schedule
- Validation per step
- Persistence via adminService RPCs

## Directory Structure
```
packages/web/src/pages/admin/tournament-form/
├── types.ts                    # Types and constants
├── BasicsStep.tsx              # Step 0: Tournament basics
├── ConfigurationStep.tsx      # Step 1: Team or Individual config
├── ScheduleStep.tsx           # Step 2: Days & sessions (team format only)
├── CupActions.tsx              # Edit-mode action buttons
└── REFACTOR_PLAN.md           # This file
```

## Completed

### 1. types.ts
Extracted types and constants:
- `TeamConfigState` — team configuration form state
- `IndividualConfigState` — individual configuration form state
- `ScheduleDayState` — schedule day with sessions
- `ScheduleSessionState` — session within a day
- `DEFAULT_TOURNAMENT` — default tournament form values
- `FORMAT_SUBTYPE_OPTIONS` — format subtype dropdown options
- `MATCH_FORMAT_OPTIONS` — session match format options
- `ROSTER_TYPES` — roster type options

### 2. BasicsStep.tsx
Renders Step 0 (Basics & Format):
- Tournament name, description
- Season, course (hidden for Team Cup)
- Format category, format subtype
- Scoring type (hidden for Team Cup)
- Team size (per match) for non-team formats
- Hole count / 9-hole selection for scramble_6
- Start date, end date, status

Props:
- `tournament`, `errors`, `seasons`, `courses`, `formatCategory`, `isTeamCup`, `courseSelectValue`
- `individualConfig`, `setIndividualConfig`
- `onInputChange`, `onDateChange`, `onTeamSizeInput`

### 3. ConfigurationStep.tsx
Renders Step 1 (Configuration):
- Delegates to `TeamConfiguration` for team formats
- Delegates to `IndividualConfiguration` for individual formats

**TeamConfiguration:**
- Roster size, total teams, roster type
- Points to win config (total points, points to win, defending champ advantage)
- Last year's champion
- Points rule (JSON textarea — TODO: replace with structured inputs)
- Allow substitutions toggle
- Notes

**IndividualConfiguration:**
- Tee time interval, cut line
- Max handicap cap (net scoring only)
- Handicap adjustment rule
- Notes

Props:
- `formatCategory`, `teamConfig`, `individualConfig`, `errors`, `isNetScoring`
- `onTeamConfigChange`, `onIndividualConfigChange`

### 4. ScheduleStep.tsx
Renders Step 2 (Schedule) — team format only:
- Add/remove days
- Day number, date, course per day
- Add/remove sessions per day
- Session name, match format, max matches, points per match, team format toggle

Props:
- `schedule`, `courses`, `errors`
- `onAddDay`, `onRemoveDay`, `onUpdateDayField`
- `onAddSession`, `onRemoveSession`, `onUpdateSessionField`

### 5. CupActions.tsx
Renders edit-mode action buttons:
- Manage Rounds (non-team formats)
- Import Season Teams (scramble_6)
- Generate Cup Matches (team format)
- Record Points (team format)

Props:
- `tournamentId`, `formatCategory`, `scoringType`, `loading`
- `onManageRounds`, `onImportSeasonTeams`, `onGenerateCupMatches`, `onRecordCupPoints`

## Remaining

### 6. Rewrite TournamentForm.tsx orchestrator
Replace the monolithic component with a thin orchestrator that:
- Imports all new components from `tournament-form/`
- Keeps all state (`tournament`, `teamConfig`, `individualConfig`, `schedule`, `errors`, `loading`, `fetchingData`, `submitError`, `activeStep`, `cupActionLoading`)
- Keeps all handlers (`handleInputChange`, `handleDateChange`, `handleTeamSizeInput`, `handleTeamConfigChange`, `handleIndividualConfigChange`, schedule handlers, `handleGenerateCupMatches`, `handleImportSeasonTeams`, `handleRecordCupPoints`, `handleSubmit`, `handleNext`, `handleBack`)
- Keeps all validators (`basicsValidator`, `configurationValidator`, `scheduleValidator`, `validateStep`, `validateAll`)
- Keeps all data fetching effects (`fetchData`, `fetchTournament`)
- Keeps persistence logic (`sanitizeTeamConfig`, `sanitizeIndividualConfig`, `sanitizeSchedule`, `persistExtendedData`)
- Removes old render functions (`renderBasicsStep`, `renderTeamConfiguration`, `renderIndividualConfiguration`, `renderScheduleStep`, `renderConfigurationStep`, `renderStepContent`)
- Uses new components in `renderStepContent()` switch

### 7. Verify behavior unchanged
- Create/edit tournament flow works identically
- Validation errors display in same places
- Schedule editor add/remove works
- Cup actions trigger correctly
- Data persistence unchanged

## Future Improvements (post-refactor)
- Replace `points_rule` JSON textarea with structured inputs
- Extract step validation logic into a custom hook
- Extract data fetching logic into a custom hook
- Consider a `useTournamentForm` hook to own all state
- Standardize error/notification UX across admin pages (remove `alert(...)`)
