# SAPS Golf Tournament Guide

This guide covers everything you need to know to participate in and manage Team Cup tournaments using the SAPS Golf app.

---

## Table of Contents

1. [Overview](#overview)
2. [Key Terms & Definitions](#key-terms--definitions)
3. [Tournament Flow Diagram](#tournament-flow-diagram)
4. [For Players](#for-players)
   - [Before the Tournament](#before-the-tournament)
   - [During Play](#during-play)
   - [Confirming Scores](#confirming-scores)
5. [For Administrators](#for-administrators)
   - [Setting Up a Tournament](#setting-up-a-tournament)
   - [Managing the Schedule](#managing-the-schedule)
   - [Monitoring Progress](#monitoring-progress)
6. [Match Formats Explained](#match-formats-explained)
7. [Handicap Calculations](#handicap-calculations)
8. [Scoring & Points](#scoring--points)
9. [Troubleshooting & FAQ](#troubleshooting--faq)

---

## Overview

The SAPS Golf app supports **Team Cup Play** tournaments—multi-day events where two teams compete across various match formats (Four-Ball, Foursomes, Singles, Shamble, etc.). Each match is worth points, and the team with the most points at the end wins the cup.

### What Makes Team Cup Different?

| Regular Tournament | Team Cup Tournament |
|-------------------|---------------------|
| Individual stroke play | Team vs Team matches |
| Single course/format | Multiple formats per day |
| One scoring type | Format-specific handicaps |
| Individual leaderboard | Team standings + individual stats |

---

## Key Terms & Definitions

### Tournament Structure

| Term | Definition |
|------|------------|
| **Tournament** | The overall event (e.g., "2025 SAPS Cup") spanning one or more days |
| **Day** | A single day of competition (Day 1, Day 2, etc.) |
| **Session** | A time block within a day (e.g., "Morning Four-Ball", "Afternoon Singles") |
| **Match** | A single pairing/grouping within a session where players compete |

### Teams & Players

| Term | Definition |
|------|------------|
| **Tournament Team** | One of the competing sides (e.g., "Team USA" vs "Team Europe") |
| **Roster** | The list of players assigned to a tournament team |
| **Home Team** | The team listed first in a match pairing |
| **Away Team** | The team listed second in a match pairing |

### Match Formats

| Format | Players per Side | Description |
|--------|-----------------|-------------|
| **Four-Ball** | 2 | Each player plays their own ball; best net score of the pair counts per hole |
| **Foursomes** | 2 | Partners alternate shots on the same ball |
| **Singles** | 1 | One-on-one match play |
| **Shamble** | 2 | Both players tee off, pick the best drive, then each plays their own ball in |
| **Scramble** | 2-4 | Team picks the best shot after each stroke; all play from that spot |
| **Best Ball** | 2 | Similar to Four-Ball; best score of the team counts |

### Scoring Terms

| Term | Definition |
|------|------------|
| **Gross Score** | Actual strokes taken (no handicap adjustment) |
| **Net Score** | Gross score minus handicap strokes received |
| **Course Handicap** | Adjusted handicap based on tee slope/rating |
| **Handicap Index** | Your official 18-hole handicap index |
| **Stroke Index** | Hole difficulty ranking (1 = hardest, 18 = easiest) |
| **Points** | What each match is worth (typically 1 point per match) |

### Match Status

| Status | Meaning |
|--------|---------|
| **Scheduled** | Match is set up but not started |
| **In Progress** | Scores are being entered |
| **Pending Confirmation** | Scores entered, awaiting both teams to confirm |
| **Completed** | Both teams confirmed; points awarded |

---

## Tournament Flow Diagram

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         TOURNAMENT LIFECYCLE                                 │
└─────────────────────────────────────────────────────────────────────────────┘

  ┌──────────────┐
  │   SETUP      │  Admin creates tournament, teams, schedule
  │   (Admin)    │
  └──────┬───────┘
         │
         ▼
  ┌──────────────┐
  │  ROSTER      │  Admin assigns players to teams
  │  ASSIGNMENT  │  Players receive notification
  └──────┬───────┘
         │
         ▼
  ┌──────────────┐
  │   MATCH      │  Admin creates session matches
  │   CREATION   │  Assigns player pairings & tee times
  └──────┬───────┘
         │
         ▼
┌────────────────────────────────────────────────────────────────────────────┐
│                           DAY OF PLAY                                       │
├────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│   ┌──────────────┐     ┌──────────────┐     ┌──────────────┐              │
│   │  CHECK IN    │────▶│  PLAY ROUND  │────▶│ ENTER SCORES │              │
│   │  View tee    │     │  Golf!       │     │ Hole-by-hole │              │
│   │  time/format │     │              │     │ on scorecard │              │
│   └──────────────┘     └──────────────┘     └──────┬───────┘              │
│                                                     │                       │
│                                                     ▼                       │
│                                            ┌──────────────┐                │
│                                            │   CONFIRM    │                │
│                                            │   SCORES     │                │
│                                            │ Both teams   │                │
│                                            │ must confirm │                │
│                                            └──────┬───────┘                │
│                                                   │                         │
└───────────────────────────────────────────────────┼─────────────────────────┘
                                                    │
                                                    ▼
                                           ┌──────────────┐
                                           │   POINTS     │
                                           │   AWARDED    │
                                           │ Auto-calc    │
                                           │ winner/tie   │
                                           └──────┬───────┘
                                                  │
                                                  ▼
                                           ┌──────────────┐
                                           │  STANDINGS   │
                                           │  UPDATED     │
                                           │ Team totals  │
                                           │ Top scorers  │
                                           └──────────────┘
```

---

## For Players

### Before the Tournament

1. **Check Your Assignment**
   - Open the app and go to **Dashboard**
   - Look for "Tournament Matches" section
   - Verify your team assignment and upcoming matches

2. **Review Your Handicap**
   - Your tournament handicap is locked at registration
   - Check the **Players** tab in Tournament Details to see your projected handicaps per session

3. **Know Your Schedule**
   - Each session has a specific format and course
   - Note your tee times for each match

### During Play

1. **Find Your Match**
   - From Dashboard, tap your upcoming match
   - Or navigate: **Tournaments** → Select tournament → **Schedule** tab

2. **Open the Scorecard**
   - Tap **"Scorecard"** button next to your match
   - You'll see all players, their handicaps, and the hole-by-hole grid

3. **Enter Scores**
   - Tap each hole cell to enter gross scores
   - Net scores calculate automatically based on handicap strokes
   - For **Shamble**: Also mark which player's drive was used per hole

4. **Save Frequently**
   - Tap **"Save Scores"** after entering several holes
   - Scores sync to the cloud when online
   - Offline? Scores cache locally and sync when connection returns

### Confirming Scores

After all holes are entered:

1. **Review Totals**
   - Check gross and net totals for accuracy
   - Verify the match result (who won/tied)

2. **Confirm for Your Team**
   - Tap **"Confirm Scorecard"**
   - You're attesting that scores are correct

3. **Wait for Opponent**
   - Match completes when **both teams confirm**
   - Points are then automatically awarded

> ⚠️ **Important**: Once both teams confirm, scores are locked. Double-check before confirming!

---

## For Administrators

### Setting Up a Tournament

1. **Create the Tournament**
   - Go to **Admin** → **Tournaments** → **Create Tournament**
   - Select **Format Category**: Team
   - Select **Format Subtype**: Team Cup Play
   - Set dates, name, and season

2. **Configure Teams**
   - In the tournament, go to **Teams** tab
   - Create two teams (e.g., "Team A" vs "Team B")
   - Set roster size and type

3. **Add Players to Rosters**
   - Assign players to each team
   - Set handicap index overrides if needed (locks their tournament handicap)

4. **Build the Schedule**
   - Go to **Schedule** tab
   - Add Days (Day 1, Day 2, etc.)
   - For each day, add Sessions:
     - Morning Four-Ball
     - Afternoon Foursomes
     - Singles, etc.
   - Set course and points per match for each session

### Managing the Schedule

1. **Create Matches**
   - Within each session, click **"Add Match"**
   - Select home/away players from each team's roster
   - Assign tee times
   - Set player tee selections (Gold, Green, etc.)

2. **Generate Matches Automatically**
   - Use **"Generate Matches"** to auto-create pairings
   - System distributes players evenly across matches

3. **Edit Matches**
   - Click any match to modify players, tee time, or course
   - Changes reflect immediately

### Monitoring Progress

1. **Live Standings**
   - **Overview** tab shows current team point totals
   - **Top Scorers** leaderboard shows individual contributions

2. **Match Status**
   - **Schedule** tab shows status of each match
   - Green = Completed, Yellow = In Progress, Gray = Scheduled

3. **Confirmation Tracking**
   - See which matches are awaiting confirmation
   - Contact players if confirmations are delayed

---

## Match Formats Explained

### Four-Ball (Best Ball)
- **Players**: 2 per side (4 total)
- **How it works**: Each player plays their own ball throughout. On each hole, the team's score is the **lower net score** of the two partners.
- **Handicap**: 85% of index, applied to course handicap
- **Example**: Player A nets 4, Player B nets 5 → Team scores 4

### Foursomes (Alternate Shot)
- **Players**: 2 per side (4 total)
- **How it works**: Partners share one ball and alternate shots. One player tees off on odd holes, the other on even holes.
- **Handicap**: Combined team handicap (typically 50% of each player)
- **Example**: Player A drives hole 1, Player B hits second shot, A hits third, etc.

### Singles
- **Players**: 1 per side (2 total)
- **How it works**: Head-to-head match play. Each player plays their own ball.
- **Handicap**: 100% of index
- **Scoring**: Lower net score wins the hole; most holes won wins the match

### Shamble
- **Players**: 2 per side (4 total)
- **How it works**: Both players tee off. Team selects the best drive. From there, each player plays their own ball to the hole. Best net score counts.
- **Handicap**: 75% of index
- **Drive tracking**: Scorecard tracks whose drive was used each hole

### Scramble
- **Players**: 2-4 per side
- **How it works**: All players hit, team picks best shot, all play from there. Repeat until holed.
- **Handicap**: Team handicap (35% low + 15% high for 2-person)
- **One score**: Team enters a single score per hole

---

## Handicap Calculations

### How Course Handicap is Calculated

```
Course Handicap = (Handicap Index × Slope ÷ 113) + (Rating - Par)
```

### Format Adjustments

| Format | Adjustment |
|--------|------------|
| Singles | 100% of index |
| Four-Ball / Best Ball | 85% of index |
| Shamble | 75% of index |
| Scramble (2-person) | 35% low + 15% high |
| Foursomes | 50% combined |

### Stroke Allocation

- Strokes are given on holes based on **Stroke Index** (handicap holes)
- Stroke Index 1 = hardest hole, gets strokes first
- If you get 8 strokes, you receive 1 stroke on holes with Stroke Index 1-8

---

## Scoring & Points

### Match Scoring

| Result | Home Points | Away Points |
|--------|-------------|-------------|
| Home Wins | 1.0 | 0.0 |
| Away Wins | 0.0 | 1.0 |
| Tie (Halved) | 0.5 | 0.5 |

### Determining the Winner

- **Net Score Match**: Lower total net score wins
- **Match Play**: Count holes won (not used in current Team Cup format)

### Team Standings

- Sum of all match points per team
- Displayed on Tournament Overview
- Updated in real-time as matches complete

---

## Troubleshooting & FAQ

### Q: I can't see my match on the Dashboard
**A:** Check that:
- You're logged in with the correct account
- You've been assigned to a tournament team
- The match has been created by an admin

### Q: My handicap looks wrong
**A:** Tournament handicaps are:
- Locked at registration (index_override)
- Adjusted by format (85%, 75%, etc.)
- Calculated for the specific tee you're playing

Check the **Players** tab for your projected handicaps per session.

### Q: Scores won't save
**A:** Try:
1. Check your internet connection
2. Pull down to refresh the scorecard
3. If offline, scores cache locally and sync when online
4. Contact an admin if issues persist

### Q: I confirmed by mistake
**A:** Contact a tournament administrator. They can reset the confirmation status if needed (requires database access).

### Q: The match result seems wrong
**A:** Before confirming:
1. Verify all hole scores are entered correctly
2. Check that handicap strokes are applying to the right holes
3. Review net totals for each player

### Q: How do I know when it's my turn to play?
**A:** Check:
- Dashboard → Tournament Matches section
- Tournament Details → Schedule tab
- Look for your tee time and session

---

## Quick Reference Card

### Player Checklist
- [ ] Check team assignment before tournament
- [ ] Review schedule and tee times
- [ ] Know your format for each session
- [ ] Enter scores hole-by-hole during play
- [ ] Save scores frequently
- [ ] Confirm scorecard after round
- [ ] Wait for opponent confirmation

### Admin Checklist
- [ ] Create tournament with Team Cup format
- [ ] Set up two teams
- [ ] Assign players to rosters
- [ ] Build schedule (days → sessions)
- [ ] Create matches with player pairings
- [ ] Monitor match progress
- [ ] Verify all matches confirmed
- [ ] Announce final standings

---

*Last updated: December 2025*
*For technical support, contact your tournament administrator.*
