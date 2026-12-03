# SAPS 2027 Scoring: "9 and 9" — Rules Spec (draft for review)

Written for: SAPS league board and admins reviewing the proposed 2027 scoring.
Status: draft. Items marked **Open** need a decision before implementation.

## 1. Overview

Each Monday a player plays two games, each worth up to 9 points, for a maximum of 18 points per week.

- **Game 1 — Match play:** against an opponent, for up to 9 points.
- **Game 2 — Division net ranking:** against everyone in the player's division that week, for up to 9 points.

A player's **weekly score** is Game 1 points + Game 2 points.

A player who skips the round gets **zero** for both games.

## 2. Teams and divisions

- **Teams:** 6 players per team. The number of teams depends on how many players sign up.
- **Divisions:** there are always **6 divisions**, one per team position. A player's division each week is their team position (1–6) in that week's match.
- Positions can change from week to week, but once a week's matches are set the positions, and so the divisions, are locked for that week.
- Division size follows the number of teams (one player per team in each division).

**Decided (O-1):** division = the player's locked team position for the week.

## 3. Game 1 — Match play (up to 9 points)

Played as a nine-hole match against an opponent, scored on net score using the existing handicap rules.

| Result | Points |
|---|---|
| Win a hole on net | 1 |
| Tie a hole on net | 0.5 |
| Lose a hole on net | 0 |

Maximum for the match: 9 points.

### Opponent does not show, or the player plays alone

If the opponent does not show, the player automatically earns **5 points** for Game 1. This is the same whether the player plays alone or the opponent doesn't arrive.

The board decides which situations qualify. See open question O-2.

### Player does not show

A player who does not show earns **0 points** for Game 1 and **0 points** for Game 2. Their opponent still gets the 5-point auto-win.

## 4. Game 2 — Division net ranking (fixed pool, 0.5 to 9 points)

Each division has a fixed pool of points: the sum of the points for each place. Ties split the pool for the places they occupy, so no points are added or lost.

**Points by place** (for a division of 18):

`points(place) = max(0.5, 9 − 0.5 × (place − 1))`

| Place | 1st | 2nd | 3rd | 4th | 5th | 6th | 7th | 8th | 9th | 10th | 11th | 12th | 13th | 14th | 15th | 16th | 17th | 18th |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Points | 9 | 8.5 | 8 | 7.5 | 7 | 6.5 | 6 | 5.5 | 5 | 4.5 | 4 | 3.5 | 3 | 2.5 | 2 | 1.5 | 1 | 0.5 |

The division pool for 18 players is **85.5 points**.

**Ties:** players who tie share the total of the places they occupy, divided equally.
- Tied players occupy consecutive places starting at the place where the tie begins.
- The next player after a tie takes the next place number, not the next available value. Example: after a three-way tie for 1st, the next player is 4th.

**Players who forfeit** (do not show) are placed after everyone who played and earn **0 points**. Their places are not paid out (decided; see O-7).

### Worked examples

1. **Three-way tie for first.** Places 1, 2, 3 are shared: (9 + 8.5 + 8) ÷ 3 = **8.5 each**. The next player is 4th and earns **7.5**.
2. **Two-way tie for first.** Places 1 and 2 are shared: (9 + 8.5) ÷ 2 = **8.75 each**. The next player is 3rd and earns **8**.
3. **Three-way tie for second.** Places 2, 3, 4 are shared: (8.5 + 8 + 7.5) ÷ 3 = **8 each**. The next player is 5th and earns **7**.
4. **Two-way tie for last among those who played (14th and 15th of 18, with 15 played).** Places 14 and 15 are shared: (2.5 + 2) ÷ 2 = **2.25 each**. Only if the tie is among played players.
5. **Four forfeits in a division of 18.** 14 players played and take places 1–14. The worst played round is 14th and earns **2.5**. The four forfeits earn 0. Their places (15–18, worth 2 + 1.5 + 1 + 0.5 = 5.0) are not paid out.
6. **Division of 18, no ties, all played.** 1st earns 9, 18th earns 0.5, and the division pays out the full 85.5.

The pool depends on the number of players in the division, so a division with a different size has a different total. The division sizes are set by signups (section 2).

## 5. Solo rounds and gimmes

A player playing alone:
- Earns the **5-point auto-win** for Game 1 (no opponent).
- Plays Game 2 as normal, ranked against the division.
- Uses the **league-wide gimme limit** for the round.

**Gimme limit:** one setting for the whole league, currently **2 feet**. It can be changed by the board without a code change, and is stored in `leagues.config` (key `scoring.gimmeLimitFeet`).

**Open:** whether the gimme limit applies only to solo rounds, or to all rounds. See O-3.

## 6. Handicap index

- **Every played round counts toward the index.** Whether solo rounds count is a per-season admin setting (Handicaps → "Count solo rounds", off by default).
- The index uses the player's gross score for the round, as it does today.
- The change from 3× round weighting to a different multiplier is **not part of this change**. It is a later feature.

## 7. Team score

- Each team's weekly total is the **best 4 weekly scores** of its 6 players, summed.
- This is the same best-4-of-6 approach as last year, but applied to **weekly scores** (Game 1 + Game 2) instead of match points.
- A player who did not play has a weekly score of 0 and only counts if fewer than 4 players played.

**Season standings:**
- **Teams:** the season total of the weekly best-4 team totals. Teams with equal totals share a place.
- **Players:** the season total of weekly scores, with match and division points shown separately. Equal totals share a place.
- Only finalized weeks count. An admin finalizes each week from Admin → Weekly Results.

## 8. Season configuration

These values live in `leagues.config` (SAPS values shown). The board can change them without a migration.

| Key | Value | Meaning |
|---|---|---|
| `scoring.gameMaxPoints` | 9 | Max points per game |
| `scoring.matchHolePoints.win` | 1 | Points for winning a hole |
| `scoring.matchHolePoints.halve` | 0.5 | Points for halving a hole |
| `scoring.noShowMatchPoints` | 5 | Auto points for an opponent no-show or a solo round |
| `scoring.divisionMinPoints` | 0.5 | Floor for division points |
| `scoring.divisionStepPoints` | 0.5 | Points lost per place |
| `scoring.divisionCount` | 6 | Number of divisions |
| `scoring.teamBestN` | 4 | Best players counted per team |
| `scoring.teamSize` | 6 | Players per team |
| `scoring.gimmeLimitFeet` | 2 | Gimme limit (see section 5) |

## 9. Open questions

- **O-1 Division placement (decided):** the player's locked team position for the week.
- **O-2 Opponent no-show:** what counts as "no show" (no arrival by tee time, or no score by a deadline)? Who decides?
- **O-3 Gimme limit scope:** solo rounds only, or all rounds?
- **O-4 Mixed weeks (decided):** the player who plays gets 5 points for Game 1; the no-show gets 0 for both games.
- **O-5 Team score ties:** how are teams with equal totals ranked? (For now they share a place.)
- **O-7 Forfeit points (decided for now):** points for places taken by forfeits stay unpaid, so a division with forfeits pays less than its pool. Revisit after testing the 2026 replay, since shared payouts may not split fairly.
- **O-6 Playoffs:** do the new rules apply to playoff weeks, or only the regular season?

## 10. Not in scope for this change

- The index multiplier change (3× to another value).
- Tournament scoring.
- Changes to the existing 2026 season.
