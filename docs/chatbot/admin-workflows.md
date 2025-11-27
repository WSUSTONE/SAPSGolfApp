# Admin Workflow Playbook

## Weekly Preparation Checklist
1. Review roster changes and confirm each team has 6 active players.
2. Verify tee assignments and course rotations for the upcoming week.
3. Confirm scores from prior week are finalized and standings refreshed.
4. Send reminder email to players and captains (Templates > Week Reminder).

## Generate Weekly Schedule
- Navigate to Admin Dashboard > Scheduling.
- Use **Generate Week** to create matchups; confirm foursome pairings.
- Assign tee times; adjust manually if conflicts arise.
- Mark schedule as **Ready** so players see match info.

## Start the Week
- From Admin Dashboard, run the **Pre-Week Validation** tool:
  - Flags missing players, tee assignments, or course settings.
  - Fix blockers before proceeding.
- Click **Start Week** to open scoring and notify players.

## Score Collection & Entry
- Encourage app score entry; monitor matches flagged as incomplete.
- For manual input, go to Admin Dashboard > Matches > Enter Scores.
- Use **Bulk Complete** to mark verified matches and update standings.

## Post-Week Tasks
1. Refresh leaderboards and confirm team points saved to matches table.
2. Send recap email highlighting pot game winners and notable stats.
3. Archive week data if necessary and prep for next rotation.

## Roster & Index Management
- Player changes: Admin Dashboard > Teams > Manage Roster.
- Update index: Admin Dashboard > Players > Update Handicap (syncs with USGA feed).
- Promote inactive golfers via Players > Inactive Pool.

## Tournament Management

### Creating Tournaments
1. Go to **Admin Dashboard > Tournaments**.
2. Click **Create Tournament** and choose format:
   - **Individual**: Stroke play events
   - **Team**: Team Cup-style multi-day events
3. Set dates, course, and registration options.

### Team Cup Setup
1. Create tournament days and sessions (morning/afternoon).
2. Assign match formats per session (best ball, shamble, scramble, singles).
3. Build team rosters from registered players.
4. Generate session matches with player pairings.

### Session Match Scorecards
- Open from Admin Dashboard > Tournaments > [Tournament] > Session Matches.
- Enter hole-by-hole scores for all players.
- System auto-calculates net scores, team totals, and match winner.
- Scores save to `tournament_hole_scores` and `tournament_match_results` tables.

## Player Impersonation

### What It Does
- Allows admins to view the app as any player would see it.
- Useful for troubleshooting player-specific issues.
- Does NOT allow editing on behalf of the player (read-only view).

### How to Use
1. Click the **person icon** in the top navigation bar.
2. Search for a player by name or email.
3. Click **Impersonate** to switch to their view.
4. A banner shows you're viewing as that player.
5. Click **Stop Impersonating** to return to your admin view.

### Use Cases
- Debug why a player can't see their match.
- Verify handicap and tee assignments display correctly.
- Test player-specific features before rollout.

## Admin Mode Toggle
- Toggle **Admin Mode** in the navigation to enable/disable admin features.
- When ON: Full admin access to edit scores, manage data.
- When OFF: View-only mode, see app as a regular user would.

## Troubleshooting
- **Missing match**: Verify team assignment and week activation.
- **Score conflicts**: Use Match History to compare entries; adjust manually.
- **Data not refreshing**: Check Supabase status, then re-run materialized view refresh.
- **Tournament scores not saving**: Verify migration `20251127_tournament_scoring_schema.sql` is applied.
- **Player can't see tournament**: Check tournament_players registration.
