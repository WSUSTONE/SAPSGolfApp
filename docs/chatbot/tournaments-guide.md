# Tournament Guide

## Overview
SAPS Golf supports two types of tournaments:
- **Individual Stroke Play**: Traditional stroke play events where each player competes individually.
- **Team Cup Play**: Ryder Cup-style events with multiple days, sessions, and match formats.

## For Players

### Viewing Tournaments
- Navigate to the **Tournaments** section from the main menu.
- See upcoming tournaments, registration status, and your participation.
- View your team assignment, match schedule, and **tee times** for Team Cup events.

### Tournament Scorecards
- Access your scorecard from the tournament match list.
- Enter hole-by-hole scores during your round.
- Scores are color-coded:
  - **Red**: Under par (birdie or better)
  - **Blue**: Par
  - **Black**: Over par (bogey or worse)

### Handicap Strokes
- A **blue dot** appears on holes where you receive a handicap stroke.
- Your **net score** displays below the gross score on stroke holes.
- The **IN** (front 9) and **OUT** (back 9) columns show gross/net totals.

### Team Cup Match Formats
- **Best Ball**: Both players play their own ball; best net score counts.
- **Shamble**: Team selects best drive, then each plays their own ball; best net counts.
- **Scramble**: Team plays one ball from the best shot each time.
- **Singles**: Individual match play.
- **Foursomes**: Alternate shot format.

## For Admins

### Creating Tournaments
1. Go to **Admin Dashboard > Tournaments**.
2. Click **Create Tournament** and select the format category:
   - **Individual** for stroke play events
   - **Team** for Team Cup-style events
3. Fill in tournament details (name, dates, course, etc.).
4. For Team Cup, configure days and sessions.

### Managing Team Cup Events
1. **Create Days**: Add tournament days with dates.
2. **Create Sessions**: Add morning/afternoon sessions with match formats.
3. **Assign Teams**: Create home and away teams with player rosters.
4. **Generate Matches**: Create session matches with player pairings.
5. **Configure Handicaps**: Set handicap adjustments per format.

### Session Match Setup
- Select players for each team from the tournament roster.
- Choose tees for each player (based on age eligibility).
- **Set tee times** for each match (e.g., 8:00 AM, 8:12 AM).
- System calculates adjusted handicaps based on match format:
  - Best Ball: 85% of index
  - Shamble: 75% of index
  - Scramble: 35% low + 15% high = team handicap

### Entering Scores
- Open the session match scorecard.
- Enter gross scores for each player hole-by-hole.
- System calculates:
  - Net scores per hole
  - Front 9 (IN) and Back 9 (OUT) totals
  - Team totals for best ball/shamble formats
  - Match winner and points

### Score Indicators
- **Colored dot**: Shows which holes a player gets strokes.
- **Green highlight**: Indicates low net score for team formats.
- **Net score below input**: Shows calculated net when stroke is received.

## Troubleshooting

### Missing Tournament
- Verify the tournament is created and has an active status.
- Check that you're registered as a tournament player.

### Can't Enter Scores
- Confirm you're assigned to the match or have admin mode enabled.
- Verify the match status allows score entry.

### Handicap Issues
- Check player handicap index is set in their profile.
- Verify tee selection has slope/rating data.
- Confirm the correct match format is selected.
