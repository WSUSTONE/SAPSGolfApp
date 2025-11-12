# Week Management Workflow

## Overview
This document describes the workflow for managing weekly matches and player handicaps.

## Workflow Stages

### 1. Generate Player Matches (Scheduled)
**Function:** `populate_player_matches_for_week(week_number, season_id, nine_to_play)`

**What it does:**
- Creates player_matches for all team matches in the week
- Calculates initial handicaps from current player indexes
- Assigns tee times (3:00 PM - 3:50 PM in 10-minute intervals)
- Assigns tees based on player preferences or position defaults
- Sets status to `'scheduled'`

**When to use:**
- After creating the team match schedule
- Can be regenerated if needed (will delete and recreate)

**Example:**
```sql
SELECT populate_player_matches_for_week(1, 'season-uuid-here', 'front');
```

**Result:**
- Player matches created with initial handicaps
- Status: `scheduled`
- Handicaps can still change if player indexes are updated

---

### 2. Start Week (Lock Handicaps)
**Function:** `start_week(week_number, season_id)`

**What it does:**
- Recalculates all handicaps from **current** player indexes
- Locks handicaps for the week (no more changes)
- Changes status from `'scheduled'` → `'upcoming'`
- Updates parent matches to `'upcoming'` as well

**When to use:**
- Right before the week starts (e.g., Monday before Wednesday matches)
- After all player index updates are complete
- Only once per week

**Example:**
```sql
SELECT start_week(1);  -- For active season
SELECT start_week(2, 'season-uuid-here');  -- For specific season
```

**Result:**
- All player_matches for the week have locked handicaps
- Status: `upcoming`
- Ready for play

---

### 3. During/After Play
**What happens:**
- Handicaps remain locked (stored values don't change)
- Scores are entered against these locked handicaps
- Points are calculated based on locked handicaps
- Match status changes to `'in_progress'` → `'completed'`

**Important:**
- Even if a player's index changes during the week, the handicap for that week's matches stays the same
- This ensures fair play and consistent scoring

---

## Status Flow

```
scheduled → upcoming → in_progress → completed
    ↑           ↑
    |           |
Generate    Start Week
Matches    (Lock HCP)
```

## Handicap Calculation

**Formula:** `(Player Index × Tee Slope / 113) rounded to nearest integer`

**Example:**
- Player Index: 12.5
- Tee Slope: 120
- Course Handicap: ROUND(12.5 × 120 / 113) = ROUND(13.27) = **13**

**Tee Slope Sources:**
1. From `tees` table if available
2. Defaults to 113 if not available

---

## Admin UI Integration

### Generate Player Matches Button
- Calls `populate_player_matches_for_week()`
- Shows success message with count of matches created
- Can be used to regenerate if needed

### Start Week Button (NEW)
- Calls `start_week()`
- Shows confirmation dialog: "This will lock handicaps for week X. Continue?"
- Shows success message with count of matches updated
- Disabled if week already started (status = 'upcoming')

---

## Database Schema

### player_matches columns used:
- `player_handicap` (INTEGER) - Locked course handicap for player
- `opponent_handicap` (INTEGER) - Locked course handicap for opponent
- `player_tee_id` (UUID) - Tee used by player
- `opponent_tee_id` (UUID) - Tee used by opponent
- `status` (TEXT) - 'scheduled', 'upcoming', 'in_progress', 'completed'

### players columns used:
- `index` (NUMERIC) - Current handicap index (can change anytime)

### tees columns used:
- `slope` (INTEGER) - Tee slope rating for handicap calculation
- `rating` (NUMERIC) - Tee course rating (future use)

---

## Best Practices

1. **Generate matches early in the week** - Gives players time to see their schedule
2. **Start week 1-2 days before play** - Locks in final handicaps after any index updates
3. **Don't regenerate after starting** - Would lose locked handicaps
4. **Update player indexes before starting week** - Ensures accurate handicaps

---

## Future Enhancements

- Automatic week start on a schedule (e.g., every Monday at 6 PM)
- Email notifications when week starts
- Handicap history tracking (before/after start week)
- Admin override for individual handicap adjustments
