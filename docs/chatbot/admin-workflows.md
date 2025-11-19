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

## Troubleshooting
- **Missing match**: Verify team assignment and week activation.
- **Score conflicts**: Use Match History to compare entries; adjust manually.
- **Data not refreshing**: Check Supabase status, then re-run materialized view refresh.
