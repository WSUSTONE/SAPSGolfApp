## v1.6.6 — December 26, 2026

_Changes since v1.6.5_

### Features
- Android R8 shrinking; Expo SDK 58.1.5 patches (for 1.6.6) (#247)
- Champion team can draft open positions
- Assign OpenStreetMap greens to holes by clicking them
- Greens import uses flags when no green is drawn, and allows placing greens by hand
- Live 9 and 9 division board ("This Week")
- 9 and 9 season standings on the leaderboards (#172)
- 9 and 9 weekly results card on the dashboard (#179)
- Show 9 and 9 points and gimme limit on the scoring screen (#178)
- 9 and 9 season switch and Weekly Results admin tab (#180)

### Bug Fixes
- GPS list includes our own courses; course save uses real columns
- Season draft uses the database pick order and new RPCs
- Web scorecards and admin checks follow 9 and 9 point rules
- Split multi-course resorts by golf:course:name in the OSM import
- Wait for scoring to settle before moving to the next hole
- Live location on the hole map, OpenGolf duplicate listings

### Maintenance
- Regenerate types
- Regenerate types
- Regenerate types; add 9 and 9 TEST week 3 edge-case script
- Regenerate types for the division board function
- Regenerate types for 9 and 9 standings views
- 9 and 9 test data and cleanup scripts for the 2027 season
- Regenerate types for 9 and 9 points helpers
- Regenerate types for sync_nine_and_nine_week
- Regenerate types for opengolf_alias_ids

---

## v1.6.5 — November 26, 2026

_Changes since v1.6.4_

### Features
- Upgrade to Expo SDK 58 / React Native 0.88 for the iOS 27 SDK
- Use an ArcGIS API key for hole map imagery when set
- Satellite imagery on the hole map
- Add 2027 "9 and 9" scoring engine
- Add 2027 "9 and 9" scoring rules to the league config

### Bug Fixes
- Reliable lockfile with per-major overrides on Node 24 / npm 11
- Restore the SDK 58 lockfile that passes npm ci
- Regenerate lockfile after merging master into SDK 58
- Stop ignoring google-services.json so EAS uploads it

### Maintenance
- Have Dependabot skip @types/node major updates
- Set up EAS Update and stop tracking env files

### Other Changes
- Let the CI workflow read pull requests for the path filter
- Cut GitHub Actions minutes
- Use migration-generated Supabase types as the committed source
- Check generated Supabase types, add Dependabot config, remove unused test workflow
- Run SQL tests with psql

---

## v1.6.4 — November 25, 2026

_Changes since v1.1.17_

### Features
- Import OpenStreetMap holes that have no name tag and pair greens by hole-line end
- Show distance to green on tournament scorecards
- Advance to the next hole when a score completes the current one
- Hole map with tee-oriented view and yardage between points
- Show front, middle, and back distances to the green
- Store green outlines and tee points from OpenStreetMap
- Show distance to green during matches and on the GPS screen
- Link courses to OpenGolf and import OpenStreetMap greens
- Unified GPS round mode with score entry and scorecard
- GPS distance-to-green feature (test screen)
- Add Season Schedule screen
- Remove hamburger menu, consolidate into More tab
- Add Awards tab, tournament columns, and finalized badge to season recap
- Add B3O4 RPC-based team scoring, ghost player support, and individual leaderboard sorting
- Add multi-round tournament tee time display and playing-group format support
- Add combo tee per-hole badge support and Best 3 of 4 Net scoring type
- Add best-ball scoring support to ScoringScreen
- Player profile avatars, index performance constant, regenerated types
- Profile photo, weekly index trend chart, index performance leaderboard
- Horse race player-facing views + admin PDF tee sheet export
- Add horse race tournament support with decline functionality and bracket view
- Add Best 3 of 4 scoring utilities and comprehensive test coverage
- Add best 3 of 4 net scoring type and tee sheet builder for tournament rounds
- Use player names instead of team names in calendar event titles
- Consolidate Pot Games into Leaderboard screen with new Games tab
- Fix landscape layout by using safe area insets and add rotation hint icon
- Add comprehensive test suites for score calculations and date utilities
- Add Jest test suite for scoring utilities and refactor ScoringScreen to use shared computeMatchResult function
- Prevent selection of completed weeks in tee sheet and improve default week selection logic
- Refactor DashboardScreen match cards to fix perspective logic and improve layout
- Pass player absence flags through to score completion RPC
- Improve error message handling in ScoringScreen round completion
- Add split_week_number field to Season type for split-season team standings support
- Add split-season support for team scoring and remove handicap index movement cap
- Add team rank and win stats to dashboard leaderboard display and fix mobile points calculation
- Add automatic tee time change notifications and background calendar sync
- Implement best-4 scoring for team matches and fix team leaderboard to handle departed players
- Add delete and resolve actions to feedback management and fix merge_players statistics handling
- Split flyers into separate table from documents and update storage bucket references
- Add rookie badge to player displays and remove location pin emoji across UI
- Add rookie indicator chip to player displays across admin and leaderboard views
- Replace pot game payout view with unified leaderboard and add team position filtering
- Add tournament visibility toggle and filter hidden tournaments from player views
- Replace Play tab with Tee Sheet tab and improve dashboard match cards
- Standardize match completion flow with update_player_match_totals RPC and add mark_both_absent function
- Add absence report, stroke allocation tests, and dark mode navigation improvements
- Add tee sheet enhancements with handicap/tee display and restrict senior tee selection to 70+ players
- Implement persistent calendar sync with auto-refresh and improved event matching
- Add skipped_years field to player schema and apply theme colors throughout mobile app
- Add match perspective normalization to ensure correct player/opponent data orientation
- Add player absence tracking and draft card dismiss functionality
- Add theme support to authentication and common components
- Add refreshMatches function to AuthContext and integrate with Dashboard pull-to-refresh
- Add Weekly Tee Sheet screen with navigation from Dashboard and Play screens
- Add theme support to tournament components and integrate tournaments into More menu
- Remove debug console.log statements from tournament and calendar services
- Add impersonation banner, calendar integration, and enhance dashboard UI
- Redesign theme selector in MoreScreen with list-style UI
- Add side games enrollment to PlayerDetailsScreen with expandable card UI
- Replace hamburger menu with bottom tab navigation and add theme support
- Add separate KP game fee and split Settings into My Profile and Season Preferences
- Add team name editing with profanity filter and enhance match card with opponent contact info
- Add opponent contact components and enhance dashboard match cards
- Standardize navigation with CustomHeader and remove duplicate headers from screens
- Add notifications bell to header and reorganize dashboard layout
- Modernize admin active users page and add AdminHero component with theme support
- Replace email field with player identity in feedback submission
- Enhance account creation with password validation and forgot password link
- Add contact info editing to PlayerDetailsScreen for own profile
- Replace delete account alerts with dedicated confirmation screen
- Add account deletion to satisfy App Store review requirement
- Add Close button to ScoringScreen modal header
- Add league config flags for teams, season signup, and match play features
- Add tournament registration view, fix scorecard labels, and rebuild course_data with correct tee mappings
- Add league config flags for optional rules/bylaws and meeting minutes pages
- Add draft pick fallback roster display for teams during active drafts
- Pad scores to 20/best_n when player has fewer differentials for index calculation
- Add column sorting to admin players table
- Add 18 team option to draft setup
- Add DraftResultsScreen with team rosters and pick timeline
- Add notifications screen with unread tracking and mark-as-read functionality
- Add draft queue system for captains to pre-select players
- Restrict draft pick actions to team captains only
- Add Firebase App Check integration for production builds
- Add notification and calendar testing screen for admins
- Add admin-managed banner to app and display version in dashboard footer
- Improve mobile keyboard handling and add team name normalization utility

### Bug Fixes
- Pass map navigation into the distance strip instead of looking it up
- Attach the React Native window through a SceneDelegate
- Align GPS scorecard color coding to app convention
- Wire all screens and components to dynamic theme colors
- Draft screen bugs — invalid user ID fallback and stale screen width
- Remove verbose debug console.log blocks from ScoringScreen
- PlayScreen perspective bug, completed match filter, tee sheet refresh
- Clean up team screens — match status pills, dead code, edge state UX
- Handle tournament_source=mixed in PlayerDetails index display
- Add sign-out escape on PlayerSetupScreen
- Season signup visible all season, tournaments respect DB completed status
- Audit easy-wins — 0-score data, off-season crash, cross-tab nav
- Address code review findings — tee gender filter, stale state, misleading UI
- Wire chatbot URL in release builds, remove dead stack screens, fix title map
- Resolve broken navigation links and stack-accumulation bugs
- Stamp correct new version in release notes
- Raise iOS deployment target to 15.0 for Firebase SDK 12.15.0
- Correct foreign key references in tournament and scheduling queries
- Improve orientation state updates and add position field hydration for player matches
- Use actual hole numbers instead of sequential indexes for stroke allocation
- Standardize date/time formatting and fix tee time handling
- Improve draft queue player name display and move handicap features to My Profile
- Remove inner joins from team players query to show teams without players
- Fix draft order randomization and champion team handling in snake drafts
- Add handicap_index to draft picks and update label from "Hdcp" to "Index"
- Improve draft card participation text clarity and position bucket messaging
- Improve player setup error handling and add position bucket display to draft cards
- Add seasonId to Settings tee prefs + move DOB to top of admin edit dialog
- Show 100% match weight when no tournament data instead of 67%
- Use isAdmin from AuthContext for admin route guard instead of app_metadata.role

### Improvements
- Replace text-based back buttons with chevron symbol for cleaner UI
- Simplify player_matches to single-row-per-pair model and remove perspective flipping
- Remove unused getBuildNumber function and improve google-services.json reconstruction
- Move chatbot persona configs from core to league-specific implementation
- Rename shared package to core and add Claude permissions config
- Load board members from database and add tournament schema documentation
- Replace emoji camera icons with Ionicons and redesign PlayerDetailsScreen layout
- Add camera button to scorecard headers with tooltip and integrate ScorecardPhoto
- Replace ChatFab with ChatContext and add chat button to all screen headers
- Redesign scorecard views with compact headers and improved score display
- Remove custom header from PlayerDetailsScreen and update player status badge
- Add team leaderboard tab with standings and match results to LeaderboardScreen
- Enhance draft card to show completed drafts and fall back to most recent season
- Optimize notification unread count fetching and add real-time sync
- Normalize email and add email redirect URL to signup flow
- Derive Android versionCode from semver instead of timestamp
- Redesign dashboard with quick actions bar and improved layout
- Remove DraftBoardScreen and integrate board view into DraftStatusScreen

### Tests
- Raise timeout on full-scorecard RNTL test to 15s
- Add expo-network mock and offline score queue tests for PlayingGroupScorecardScreen

### Maintenance
- Remove unused module-level styles from TournamentScorecardScreen
- Update Expo dependencies flagged by expo-doctor
- Add core/.env.example template and sync package-lock files
- Bump version to 1.6.3
- Bump version to 1.6.2
- Bump version to 1.6.1
- Bump version to 1.6.0
- Add GitHub Actions CI and component testing with RNTL
- Bump version to 1.5.0
- Bump version to 1.4.14
- Add supabase CLI as a dev dependency for type generation
- Bump version to 1.4.13
- Bump version to 1.4.13
- Bump version to 1.4.12
- Bump version to 1.4.11
- Bump version to 1.4.10
- Bump version to 1.4.9
- Bump version to 1.4.8
- Bump version to 1.4.7
- Bump version to 1.4.6
- Standardize Windows release script output to use bracketed log prefixes
- Revert package-lock.json removal to maintain workspace lockfile
- Remove package-lock.json to rely on root workspace lockfile updated index match card to link back to the actual match in both web and mobile
- Bump version to 1.4.5
- Add Windsurf agent rules and comprehensive documentation for AI-assisted development
- Bump version to 1.4.3
- Bump version to 1.4.2
- Bump version to 1.3.4
- Bump version to 1.3.3 and pin Firebase dependencies to exact versions
- Add type assertions to fix TypeScript errors in adminService cleanupOrphanedPlayers
- Upgrade Babel and Supabase dependencies to latest versions
- Allow admins to override tee selection age restrictions in player details
- Bump version to 1.3.2
- Add max_handicap cap to tournament individual configs for net scoring
- Cap 9-hole course handicap at 20 in recalculate_player_match_handicaps
- Add email parameter to update_own_profile RPC and drop stale 7-param overload
- Refactor tee selection card rendering to extract computed values and simplify conditional logic
- Add tee selection by age preference editor to player details screen
- Fix tournament handicap card to use active season and handle 9-hole differentials
- Fix years of membership calculation to count current year
- Improve error handling in account creation, draft results, calendar, and notification services
- Add side games management with pot game fees and payment tracking
- Improve error handling and user feedback across profile setup and data loading screens
- Refactor TournamentLeaderboard with improved scramble_6 scoring and shared formatTeeTime utility
- Add tee time preference conflict warnings to match scheduling interfaces
- Add tee time preference to player profiles with conflict detection in match scheduling
- Add scramble_6 team scorecard entry screen with hole-by-hole input
- Add tournament team scorecard entry with timezone-safe date parsing
- Add scramble_6 scoring type support to tournament leaderboard
- Add branding config to LeagueConfig and apply to web app
- Update GitHub Actions for shared→core rename and add LeagueProvider
- Bump version to 1.2.7 and update dependency peer flags
- Bump version to 1.3.0 and remove watermark overlay from mobile app
- Remove @saps-golf/shared dependency and clean up package-lock
- Bump version to 1.2.6 Web: bump version to 2.0.0 shard: bump version to 1.1.0 Major overhaul to reduce extra database calls and cleaned up logging across the system
- Add proprietary license and copyright deposit documentation
- Bump version to 1.2.5
- Bump version to 1.2.4
- Revert version from 2.2.3 to 1.2.3
- Bump version to 2.2.3
- Bump version to 1.2.2
- Force Netlify cache clear for React 18 [force-deploy-web]
- Remove max-warnings from lint:ci and fix ESLint warning
- Bump version to 1.2.0 and add Firebase configuration with build documentation
- Add Firebase and calendar integration with push notifications support
- Bump version to 1.1.20 and add admin-managed banner system with documentation
- Bump version to 1.1.19 and add pot games season migration documentation
- Bump version to 1.1.18 and update expo dependencies

### Other Changes
- Pin the Supabase CLI in the migrations workflow
- Add SAPS 2027 "9 and 9" scoring rules spec
- Document course_greens and is_app_admin in db-schema
- Use 14-digit timestamps for migration files
- updating migration file
- Add step-by-step database change flow to AGENTS.md
- Document finalize_season_recap v2 upgrade and add admin finalize UI
- last major update for today
- team view
- more fixes
- large last min checkin..
- fixed scoring entry for best ball scoring
- fixing android confirm scoring buttons
- multiple fixes for calcutta and 4some creation
- updated playoff and best ball match making
- Add tournament stats to player_season_recap and draft guide page
- cleaned up match creation for 2 man net best ball side of the schedule.
- adding scroll bar and count to draft buckets
- adding playoff and consilation matches
- tournament draft finishing
- various cleanup items
- adding draft for calcutta
- ``` docs: add production phase marker to AGENTS.md
- updated eas.json
- updated player signups for tournaments and player view
- ``` chore(mobile): pin Gradle version to 8.13 across all EAS build profiles
- ``` chore: add GitHub Actions CI workflow and force-update gate for mobile
- ``` docs(core,web): add agent guidelines, index history schema docs, and index trend chart component
- adding in double/triple option for tournament scores
- ``` feat(web): rebrand horse race "sessions" to "waves" and add signups tab + auto-balance tee-time builder
- updating pdf formating
- ``` feat(mobile): add column sorting to player, team, and best ball tournament leaderboards
- added sorting so the user can sort any column
- ``` feat(web): add rostered player tracking and mismatch alerts to tournament signups tab
- ``` feat(web): add tee-time-based team builder dialog to horse race admin with wave preview and manual override
- ``` fix(mobile): patch FIRRecaptchaProvider.m to stub GACRecaptchaProvider symbol missing under static linkage in FirebaseAppCheck 12.15.0
- ``` feat(mobile,web): add leaderboard pill to group scorecard and unify tournament score entry buttons across platforms
- ``` chore(mobile): upgrade Expo to 55, React Native to 0.83.6, and Firebase packages to v25
- ``` feat(web): add quick-add team dialog and delete group functionality to TeeSheetBuilder for best_ball_2 tournaments
- ``` feat(web): add tee sheet display to tournament overview tab for all playing group formats
- ``` feat(web): add inline tee time editing, swap mode, and team move functionality to TeeSheetBuilder
- ``` feat(web,core): add ghost player support for best ball tournaments and improve tournament signup management
- ``` feat(mobile): add mark-opponent-absent button when one side fully scored and other empty
- ``` feat(mobile,web): add in-app update banner and app_releases sync script
- ``` feat(web): add per-hole elimination and finishing position tracking to horse race scoring
- ``` fix(mobile,web): unconditionally double 9-hole SAPS indexes for all 18-hole Team Cup session formats
- ``` chore(web): add @mui/system as direct dependency and resolve peer dependency conflicts
- ``` chore(core): downgrade jest to 29.7.0 and upgrade ts-jest to 29.2.6
- ``` feat(core,mobile): use current half team rank in dashboard and leaderboard when season is split
- ``` chore(core): upgrade jest to 30.4.2 and downgrade ts-jest to 27.0.3
- ``` feat(mobile,web): apply 18-hole index doubling to all team formats (best ball, shamble, scramble)
- ``` feat(mobile,web): double SAPS 9-hole handicap indexes to 18-hole before course handicap calculation
- fixing web on mobile admin button showing
- ``` feat(mobile,core,web): add hole-by-hole scorecard view with score vs par visualization
- ``` feat(web): add unmark absence functionality to AdminScoreEntry with dialog updates
- ``` feat(web): update PlayingGroupScorecard to use get_course_tees/holes RPCs and improve handicap display
- ``` feat(web): add fallback course tee loading for tournaments without course_id
- ``` feat(web,core): add best ball tournament pairings management and tee assignment
- ``` feat(web): add admin force complete button for matches stuck in_progress despite both confirmations
- ``` feat(web): exclude declined players from admin add player dropdown in tournament signups
- ``` feat(web): add admin manual player signup for tournaments with payment tracking
- ``` feat(web): update Android app download links from testing to production release
- ``` feat(web,core): add tournament decline functionality and horse race format support
- ``` feat(mobile): add buildFinishTotals function with absent player handling and update ScoringScreen to use SAPS absent rules
- ``` feat(mobile): add PositionBadge component and migrate position displays from StatusBadge to themed circular badges
- ``` feat(web,core): add playoff week support with exclusion from half-season standings and End of Year Scramble status option
- ``` feat(core,mobile,web): add split-season support with week management and half-season leaderboard views
- ``` feat(web,core): add unmark absent functionality with UI toggle buttons and absent badges in match details
- ``` feat(web): add hole score sum validation to admin score entry audit system
- ``` feat(mobile): add absent player UI indicators to scoring screen with strikethrough names and disabled score entry
- ``` feat(web): add comprehensive data audit system to admin score entry with validation rules and absent player UI improvements
- ``` feat(web): add formatted description display to tournament cards
- ``` feat(web): add previous/next match navigation buttons to MatchDetails page
- ``` feat(web): migrate PlayerManagement tee preferences to position_group-based display
- ``` feat(mobile,web,core): add player name formatting utilities and optimize horizontal scorecard layout
- ``` feat(core,web): add first_name/last_name columns to players with backfill and admin UI
- ``` feat(mobile,web): reposition tee badges before player names in scorecards and match displays
- ``` refactor(core,mobile,web): migrate tee preferences from tee_id to position_group selection
- ``` fix(web): use parseDateLocal for tournament date formatting to prevent timezone shifts
- ``` feat(web): auto-select current week and show completion banner in admin score entry
- ``` feat(mobile,web,core): add dual-side scorecard confirmation with RLS-backed persistence
- ``` feat(mobile,web): add tee badge display to scorecards and match screens
- ``` chore(mobile): remove commit hash from release notes markdown output
- ``` feat(mobile,core): add 60+ forward tee selection and tournament signup UI
- ``` fix(core,web): delegate team player replacement to RPC and fix save_team match propagation
- ``` feat(mobile): display registration deadline on tournament cards and details screen
- ``` feat(web): display registration deadline on tournament cards and signup page
- ``` feat(web): add tournament signup management with player registration and payment tracking
- ``` fix(mobile): add explicit --platform all flag and error handling to release scripts
- Add Best 3 of 4 Best Ball implementation plan and Windows release script
- lots of scoring updates and clean up
- updating claude
- Add 2025 tournament rounds data and handicap worksheet
- added picture taking for matches and did some cleanup
- draft cleanup
- removing old migrations
- ``` chore(mobile): update package-lock.json peer dependency flags
- ``` chore(web): downgrade React from v19 to v18 and add dedupe config
- ``` chore(mobile): add google-services.json reconstruction in EAS build hook
- Adding support page and routing
- v1.2.1: Fix Android manifest plugin and remove broken prebuildCommand
- ``` chore(mobile): bump version to 1.2.1 ```
- ``` feat(mobile): update Firebase App Check to use ReactNativeFirebaseAppCheckProvider
- ``` feat(mobile): update Firebase App Check to use new initializeAppCheck API
- ``` chore(mobile): enhance Firebase manifest plugin to add missing meta-data tags
- ``` feat(mobile): add Firebase App Check debug support and diagnostic tools
- ``` chore(mobile): add EAS build hooks to fix Android manifest Firebase conflicts
- ``` chore(mobile): refactor Firebase manifest plugin to use withAndroidManifest API
- ``` chore(mobile): add Firebase build configuration plugins and iOS deployment target
- ``` chore(web): add manual chunk splitting for optimized vendor bundle sizes
- updated user flow in mobile
- more auth fixes
- making logging in easier if you already have an account with this email or not when trying to do forget password or if you try to sign up with a password already in use.
- updating chat bot to know about the android and ios apps
- adding in how to find the right mobile app for you.
- added tess around auth
- fixing web tests
- last of the type fixes
- more type error fixes
- fixing lint errors
- moved tournament logs under the tournament toggle for admins
- removing more stale migrations
- tournaments satus is now automated
- cleaned up seasons/tournaments that are active to say active vs current and to have matches and schedule only look at active seasons for now
- removed remaining out of date migration files
- Add RLS policy documentation and current_player_id() function reference

---

## v1.6.3 — August 12, 2026

_Changes since v1.6.2_

### Other Changes
- last major update for today
- team view
- more fixes
- large last min checkin..

---

## v1.6.2 — August 5, 2026

_Changes since v1.6.1_

### Features
- Add multi-round tournament tee time display and playing-group format support

### Tests
- Add expo-network mock and offline score queue tests for PlayingGroupScorecardScreen

---

## v1.6.0 — August 1, 2026

_Changes since v1.5.0_

### Features
- Add combo tee per-hole badge support and Best 3 of 4 Net scoring type

### Maintenance
- Add GitHub Actions CI and component testing with RNTL

### Other Changes
- fixed scoring entry for best ball scoring
- fixing android confirm scoring buttons
- multiple fixes for calcutta and 4some creation
- updated playoff and best ball match making

---

## v1.5.0 — July 23, 2026

_Changes since v1.4.14_

### Features
- Add best-ball scoring support to ScoringScreen

### Bug Fixes
- Stamp correct new version in release notes

### Other Changes
- Add tournament stats to player_season_recap and draft guide page
- cleaned up match creation for 2 man net best ball side of the schedule.
- adding scroll bar and count to draft buckets
- adding playoff and consilation matches
- tournament draft finishing
- various cleanup items
- adding draft for calcutta
- ``` docs: add production phase marker to AGENTS.md
- updated eas.json
- updated player signups for tournaments and player view

---

## v1.4.13 — July 6, 2026

_Changes since v1.4.13_

### Features
- Player profile avatars, index performance constant, regenerated types
- Profile photo, weekly index trend chart, index performance leaderboard
- Horse race player-facing views + admin PDF tee sheet export

### Bug Fixes
- Raise iOS deployment target to 15.0 for Firebase SDK 12.15.0

### Maintenance
- Add supabase CLI as a dev dependency for type generation
- Bump version to 1.4.13

### Other Changes
- ``` chore(mobile): pin Gradle version to 8.13 across all EAS build profiles
- ``` chore: add GitHub Actions CI workflow and force-update gate for mobile
- ``` docs(core,web): add agent guidelines, index history schema docs, and index trend chart component
- adding in double/triple option for tournament scores
- ``` feat(web): rebrand horse race "sessions" to "waves" and add signups tab + auto-balance tee-time builder
- updating pdf formating
- ``` feat(mobile): add column sorting to player, team, and best ball tournament leaderboards
- added sorting so the user can sort any column
- ``` feat(web): add rostered player tracking and mismatch alerts to tournament signups tab
- ``` feat(web): add tee-time-based team builder dialog to horse race admin with wave preview and manual override
- ``` fix(mobile): patch FIRRecaptchaProvider.m to stub GACRecaptchaProvider symbol missing under static linkage in FirebaseAppCheck 12.15.0

---

## v1.4.12 — June 26, 2026

_Changes since v1.4.12_

### Other Changes
- ``` feat(mobile,web): add leaderboard pill to group scorecard and unify tournament score entry buttons across platforms
- ``` chore(mobile): upgrade Expo to 55, React Native to 0.83.6, and Firebase packages to v25
- ``` feat(web): add quick-add team dialog and delete group functionality to TeeSheetBuilder for best_ball_2 tournaments
- ``` feat(web): add tee sheet display to tournament overview tab for all playing group formats
- ``` feat(web): add inline tee time editing, swap mode, and team move functionality to TeeSheetBuilder
- ``` feat(web,core): add ghost player support for best ball tournaments and improve tournament signup management
- ``` feat(mobile): add mark-opponent-absent button when one side fully scored and other empty
- ``` feat(mobile,web): add in-app update banner and app_releases sync script
- ``` feat(web): add per-hole elimination and finishing position tracking to horse race scoring
- ``` fix(mobile,web): unconditionally double 9-hole SAPS indexes for all 18-hole Team Cup session formats
- ``` chore(web): add @mui/system as direct dependency and resolve peer dependency conflicts
- ``` chore(core): downgrade jest to 29.7.0 and upgrade ts-jest to 29.2.6
- ``` feat(core,mobile): use current half team rank in dashboard and leaderboard when season is split
- ``` chore(core): upgrade jest to 30.4.2 and downgrade ts-jest to 27.0.3

---

## v1.4.11 — June 16, 2026

_Changes since v1.4.11_

### Other Changes
- ``` feat(mobile,web): apply 18-hole index doubling to all team formats (best ball, shamble, scramble)
- ``` feat(mobile,web): double SAPS 9-hole handicap indexes to 18-hole before course handicap calculation
- fixing web on mobile admin button showing

---

## v1.4.9 — June 16, 2026

_Changes since v1.4.9_

### Features
- Add horse race tournament support with decline functionality and bracket view

### Other Changes
- ``` feat(mobile,core,web): add hole-by-hole scorecard view with score vs par visualization
- ``` feat(web): add unmark absence functionality to AdminScoreEntry with dialog updates
- ``` feat(web): update PlayingGroupScorecard to use get_course_tees/holes RPCs and improve handicap display
- ``` feat(web): add fallback course tee loading for tournaments without course_id
- ``` feat(web,core): add best ball tournament pairings management and tee assignment
- ``` feat(web): add admin force complete button for matches stuck in_progress despite both confirmations
- ``` feat(web): exclude declined players from admin add player dropdown in tournament signups
- ``` feat(web): add admin manual player signup for tournaments with payment tracking
- ``` feat(web): update Android app download links from testing to production release
- ``` feat(web,core): add tournament decline functionality and horse race format support

---

## v1.4.8 — May 26, 2026

_Changes since v1.4.8_

### Other Changes
- ``` feat(mobile): add buildFinishTotals function with absent player handling and update ScoringScreen to use SAPS absent rules
- ``` feat(mobile): add PositionBadge component and migrate position displays from StatusBadge to themed circular badges
- ``` feat(web,core): add playoff week support with exclusion from half-season standings and End of Year Scramble status option
- ``` feat(core,mobile,web): add split-season support with week management and half-season leaderboard views
- ``` feat(web,core): add unmark absent functionality with UI toggle buttons and absent badges in match details
- ``` feat(web): add hole score sum validation to admin score entry audit system
- ``` feat(mobile): add absent player UI indicators to scoring screen with strikethrough names and disabled score entry
- ``` feat(web): add comprehensive data audit system to admin score entry with validation rules and absent player UI improvements
- ``` feat(web): add formatted description display to tournament cards
- ``` feat(web): add previous/next match navigation buttons to MatchDetails page
- ``` feat(web): migrate PlayerManagement tee preferences to position_group-based display

---

## v1.4.7 — May 13, 2026

_Changes since v1.4.7_

### Other Changes
- ``` feat(mobile,web,core): add player name formatting utilities and optimize horizontal scorecard layout
- ``` feat(core,web): add first_name/last_name columns to players with backfill and admin UI
- ``` feat(mobile,web): reposition tee badges before player names in scorecards and match displays
- ``` refactor(core,mobile,web): migrate tee preferences from tee_id to position_group selection
- ``` fix(web): use parseDateLocal for tournament date formatting to prevent timezone shifts
- ``` feat(web): auto-select current week and show completion banner in admin score entry
- ``` feat(mobile,web,core): add dual-side scorecard confirmation with RLS-backed persistence
- ``` feat(mobile,web): add tee badge display to scorecards and match screens

---

## v1.4.6 — May 11, 2026

_Changes since v1.4.6_

### Features
- Add Best 3 of 4 scoring utilities and comprehensive test coverage

### Other Changes
- ``` chore(mobile): remove commit hash from release notes markdown output
- ``` feat(mobile,core): add 60+ forward tee selection and tournament signup UI
- ``` fix(core,web): delegate team player replacement to RPC and fix save_team match propagation
- ``` feat(mobile): display registration deadline on tournament cards and details screen
- ``` feat(web): display registration deadline on tournament cards and signup page
- ``` feat(web): add tournament signup management with player registration and payment tracking
- ``` fix(mobile): add explicit --platform all flag and error handling to release scripts

---

## v1.4.5 — May 5, 2026

_Changes since v1.4.5_

### Features
- Add best 3 of 4 net scoring type and tee sheet builder for tournament rounds (f83431c)
- Use player names instead of team names in calendar event titles (89355b4)
- Consolidate Pot Games into Leaderboard screen with new Games tab (6ae7fe2)
- Fix landscape layout by using safe area insets and add rotation hint icon (e6b995f)

### Maintenance
- Standardize Windows release script output to use bracketed log prefixes (2f28bb5)
- Revert package-lock.json removal to maintain workspace lockfile (87fd16d)
- Remove package-lock.json to rely on root workspace lockfile updated index match card to link back to the actual match in both web and mobile (f926e7b)

### Other Changes
- Add Best 3 of 4 Best Ball implementation plan and Windows release script (a8d7841)

---

## v1.4.4 — April 27, 2026

_Changes since v1.1.17_

### Features
- Add comprehensive test suites for score calculations and date utilities (aea55fa)
- Add Jest test suite for scoring utilities and refactor ScoringScreen to use shared computeMatchResult function (fb253ed)
- Prevent selection of completed weeks in tee sheet and improve default week selection logic (0ff8c24)
- Refactor DashboardScreen match cards to fix perspective logic and improve layout (ebfb879)
- Pass player absence flags through to score completion RPC (de1cb3c)
- Improve error message handling in ScoringScreen round completion (888274f)
- Add split_week_number field to Season type for split-season team standings support (afe5367)
- Add split-season support for team scoring and remove handicap index movement cap (277aa39)
- Add team rank and win stats to dashboard leaderboard display and fix mobile points calculation (d55e657)
- Add automatic tee time change notifications and background calendar sync (5f883f4)
- Implement best-4 scoring for team matches and fix team leaderboard to handle departed players (7dbb03d)
- Add delete and resolve actions to feedback management and fix merge_players statistics handling (4e74b58)
- Split flyers into separate table from documents and update storage bucket references (e0e3003)
- Add rookie badge to player displays and remove location pin emoji across UI (80e59eb)
- Add rookie indicator chip to player displays across admin and leaderboard views (644825b)
- Replace pot game payout view with unified leaderboard and add team position filtering (c3b9e09)
- Add tournament visibility toggle and filter hidden tournaments from player views (e153afb)
- Replace Play tab with Tee Sheet tab and improve dashboard match cards (1a6f787)
- Standardize match completion flow with update_player_match_totals RPC and add mark_both_absent function (527b1e7)
- Add absence report, stroke allocation tests, and dark mode navigation improvements (b1f0422)
- Add tee sheet enhancements with handicap/tee display and restrict senior tee selection to 70+ players (60cd575)
- Implement persistent calendar sync with auto-refresh and improved event matching (e0a9ecc)
- Add skipped_years field to player schema and apply theme colors throughout mobile app (baf05c0)
- Add match perspective normalization to ensure correct player/opponent data orientation (d67ecf4)
- Add player absence tracking and draft card dismiss functionality (89b43b6)
- Add theme support to authentication and common components (5898841)
- Add refreshMatches function to AuthContext and integrate with Dashboard pull-to-refresh (46df9b6)
- Add Weekly Tee Sheet screen with navigation from Dashboard and Play screens (6ed8875)
- Add theme support to tournament components and integrate tournaments into More menu (15372a5)
- Remove debug console.log statements from tournament and calendar services (50516da)
- Add impersonation banner, calendar integration, and enhance dashboard UI (c3543b8)
- Redesign theme selector in MoreScreen with list-style UI (8d86ad1)
- Add side games enrollment to PlayerDetailsScreen with expandable card UI (367f90e)
- Replace hamburger menu with bottom tab navigation and add theme support (0609e7d)
- Add separate KP game fee and split Settings into My Profile and Season Preferences (859e29b)
- Add team name editing with profanity filter and enhance match card with opponent contact info (ce0c70e)
- Add opponent contact components and enhance dashboard match cards (56a8a84)
- Standardize navigation with CustomHeader and remove duplicate headers from screens (410254f)
- Add notifications bell to header and reorganize dashboard layout (858873d)
- Modernize admin active users page and add AdminHero component with theme support (271a431)
- Replace email field with player identity in feedback submission (c7b49ab)
- Enhance account creation with password validation and forgot password link (4408a5d)
- Add contact info editing to PlayerDetailsScreen for own profile (7bfad10)
- Replace delete account alerts with dedicated confirmation screen (114b8da)
- Add account deletion to satisfy App Store review requirement (e200c5c)
- Add Close button to ScoringScreen modal header (bcec4ba)
- Add league config flags for teams, season signup, and match play features (99c8878)
- Add tournament registration view, fix scorecard labels, and rebuild course_data with correct tee mappings (ffa208d)
- Add league config flags for optional rules/bylaws and meeting minutes pages (43e56b1)
- Add draft pick fallback roster display for teams during active drafts (a884110)
- Pad scores to 20/best_n when player has fewer differentials for index calculation (2bf808a)
- Add column sorting to admin players table (982a064)
- Add 18 team option to draft setup (55a0825)
- Add DraftResultsScreen with team rosters and pick timeline (5a502ad)
- Add notifications screen with unread tracking and mark-as-read functionality (cd42163)
- Add draft queue system for captains to pre-select players (32004ad)
- Restrict draft pick actions to team captains only (f9409b5)
- Add Firebase App Check integration for production builds (9722098)
- Add notification and calendar testing screen for admins (ff2f084)
- Add admin-managed banner to app and display version in dashboard footer (dcfaaa1)
- Improve mobile keyboard handling and add team name normalization utility (73a3a76)

### Bug Fixes
- Correct foreign key references in tournament and scheduling queries (df2d269)
- Improve orientation state updates and add position field hydration for player matches (1cbcb88)
- Use actual hole numbers instead of sequential indexes for stroke allocation (6d791bc)
- Standardize date/time formatting and fix tee time handling (b8e718a)
- Improve draft queue player name display and move handicap features to My Profile (99968cb)
- Remove inner joins from team players query to show teams without players (471bcdd)
- Fix draft order randomization and champion team handling in snake drafts (318cdbe)
- Add handicap_index to draft picks and update label from "Hdcp" to "Index" (ed58927)
- Improve draft card participation text clarity and position bucket messaging (00c2011)
- Improve player setup error handling and add position bucket display to draft cards (c1d74ab)
- Add seasonId to Settings tee prefs + move DOB to top of admin edit dialog (4172723)
- Show 100% match weight when no tournament data instead of 67% (99ecdb8)
- Use isAdmin from AuthContext for admin route guard instead of app_metadata.role (07834cf)

### Improvements
- Replace text-based back buttons with chevron symbol for cleaner UI (9621f6b)
- Simplify player_matches to single-row-per-pair model and remove perspective flipping (d8d447a)
- Remove unused getBuildNumber function and improve google-services.json reconstruction (a114367)
- Move chatbot persona configs from core to league-specific implementation (a4391a5)
- Rename shared package to core and add Claude permissions config (a5c9bda)
- Load board members from database and add tournament schema documentation (e928dd1)
- Replace emoji camera icons with Ionicons and redesign PlayerDetailsScreen layout (8b938fe)
- Add camera button to scorecard headers with tooltip and integrate ScorecardPhoto (07afd7b)
- Replace ChatFab with ChatContext and add chat button to all screen headers (b7e4814)
- Redesign scorecard views with compact headers and improved score display (b7aa97e)
- Remove custom header from PlayerDetailsScreen and update player status badge (69d55e0)
- Add team leaderboard tab with standings and match results to LeaderboardScreen (cf6720c)
- Enhance draft card to show completed drafts and fall back to most recent season (0eeb98a)
- Optimize notification unread count fetching and add real-time sync (9f6aafe)
- Normalize email and add email redirect URL to signup flow (e369005)
- Derive Android versionCode from semver instead of timestamp (0d4a1fb)
- Redesign dashboard with quick actions bar and improved layout (bbc9c21)
- Remove DraftBoardScreen and integrate board view into DraftStatusScreen (da4c52c)

### Maintenance
- Add Windsurf agent rules and comprehensive documentation for AI-assisted development (5e3060b)
- Bump version to 1.4.3 (94a334b)
- Bump version to 1.4.2 (683b3af)
- Bump version to 1.3.4 (9832022)
- Bump version to 1.3.3 and pin Firebase dependencies to exact versions (a0c0aaa)
- Add type assertions to fix TypeScript errors in adminService cleanupOrphanedPlayers (96bbe53)
- Upgrade Babel and Supabase dependencies to latest versions (6ab65bd)
- Allow admins to override tee selection age restrictions in player details (8e80c12)
- Bump version to 1.3.2 (83d2ae7)
- Add max_handicap cap to tournament individual configs for net scoring (7c2a747)
- Cap 9-hole course handicap at 20 in recalculate_player_match_handicaps (c70682a)
- Add email parameter to update_own_profile RPC and drop stale 7-param overload (4912f6f)
- Refactor tee selection card rendering to extract computed values and simplify conditional logic (6ed36d1)
- Add tee selection by age preference editor to player details screen (7f4f416)
- Fix tournament handicap card to use active season and handle 9-hole differentials (d48788c)
- Fix years of membership calculation to count current year (80f8484)
- Improve error handling in account creation, draft results, calendar, and notification services (423a0e6)
- Add side games management with pot game fees and payment tracking (50f8365)
- Improve error handling and user feedback across profile setup and data loading screens (8ea7bad)
- Refactor TournamentLeaderboard with improved scramble_6 scoring and shared formatTeeTime utility (f63bcc0)
- Add tee time preference conflict warnings to match scheduling interfaces (68acae3)
- Add tee time preference to player profiles with conflict detection in match scheduling (cdd89f6)
- Add scramble_6 team scorecard entry screen with hole-by-hole input (f3ec971)
- Add tournament team scorecard entry with timezone-safe date parsing (0c43601)
- Add scramble_6 scoring type support to tournament leaderboard (756ffde)
- Add branding config to LeagueConfig and apply to web app (1d28f20)
- Update GitHub Actions for shared→core rename and add LeagueProvider (dfe06ae)
- Bump version to 1.2.7 and update dependency peer flags (73827b4)
- Bump version to 1.3.0 and remove watermark overlay from mobile app (c2dcea9)
- Remove @saps-golf/shared dependency and clean up package-lock (c53557e)
- Bump version to 1.2.6 Web: bump version to 2.0.0 shard: bump version to 1.1.0 Major overhaul to reduce extra database calls and cleaned up logging across the system (3efd7d7)
- Add proprietary license and copyright deposit documentation (ed6ced4)
- Bump version to 1.2.5 (3930109)
- Bump version to 1.2.4 (53eb6c6)
- Revert version from 2.2.3 to 1.2.3 (0975e36)
- Bump version to 2.2.3 (24bf637)
- Bump version to 1.2.2 (b74e31b)
- Force Netlify cache clear for React 18 [force-deploy-web] (1b459d1)
- Remove max-warnings from lint:ci and fix ESLint warning (3495b48)
- Bump version to 1.2.0 and add Firebase configuration with build documentation (a53b7a2)
- Add Firebase and calendar integration with push notifications support (0044a19)
- Bump version to 1.1.20 and add admin-managed banner system with documentation (a799351)
- Bump version to 1.1.19 and add pot games season migration documentation (43ab904)
- Bump version to 1.1.18 and update expo dependencies (e525a29)

### Other Changes
- lots of scoring updates and clean up (8b89c61)
- updating claude (bbf0ed6)
- Add 2025 tournament rounds data and handicap worksheet (b1e9c1a)
- added picture taking for matches and did some cleanup (0b27906)
- draft cleanup (4688e87)
- removing old migrations (248f7b2)
- ``` chore(mobile): update package-lock.json peer dependency flags (f0ef45b)
- ``` chore(web): downgrade React from v19 to v18 and add dedupe config (f7da741)
- ``` chore(mobile): add google-services.json reconstruction in EAS build hook (eafeed3)
- Adding support page and routing (78e29b3)
- v1.2.1: Fix Android manifest plugin and remove broken prebuildCommand (d1a56da)
- ``` chore(mobile): bump version to 1.2.1 ``` (f08f027)
- ``` feat(mobile): update Firebase App Check to use ReactNativeFirebaseAppCheckProvider (eca5838)
- ``` feat(mobile): update Firebase App Check to use new initializeAppCheck API (0484b61)
- ``` chore(mobile): enhance Firebase manifest plugin to add missing meta-data tags (f2a1dc1)
- ``` feat(mobile): add Firebase App Check debug support and diagnostic tools (735e2b6)
- ``` chore(mobile): add EAS build hooks to fix Android manifest Firebase conflicts (f2e09ae)
- ``` chore(mobile): refactor Firebase manifest plugin to use withAndroidManifest API (8b47fee)
- ``` chore(mobile): add Firebase build configuration plugins and iOS deployment target (e2ad51d)
- ``` chore(web): add manual chunk splitting for optimized vendor bundle sizes (3e27909)
- updated user flow in mobile (270f9f3)
- more auth fixes (461ee38)
- making logging in easier if you already have an account with this email or not when trying to do forget password or if you try to sign up with a password already in use. (55f91f3)
- updating chat bot to know about the android and ios apps (5960d3c)
- adding in how to find the right mobile app for you. (60dc46a)
- added tess around auth (38ffd2e)
- fixing web tests (1588282)
- last of the type fixes (7b18fac)
- more type error fixes (6a53014)
- fixing lint errors (5e2233e)
- moved tournament logs under the tournament toggle for admins (5e6b408)
- removing more stale migrations (ae0ef45)
- tournaments satus is now automated (3e4ad68)
- cleaned up seasons/tournaments that are active to say active vs current and to have matches and schedule only look at active seasons for now (199bee7)
- removed remaining out of date migration files (63e3b49)
- Add RLS policy documentation and current_player_id() function reference (69a2fb7)
