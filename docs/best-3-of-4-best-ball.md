# Best 3 of 4 Best Ball — Implementation Plan

## Format Description

4-player teams compete in a stroke play round. No two teammates play together —
playing groups are cross-team pairings. Each player records their own hole-by-hole
gross score. Per hole, each team takes the best 3 net scores of their 4 players
(dropping the worst). Total team score = sum of best-3-net across all 18 holes.
Lowest team score wins.

---

## Competitive Integrity Rules

- **Hole-by-hole scores are private during the round.** Only players in the same
  playing group can see each other's hole scores while the round is in progress.
- **Live leaderboard shows only gross/net totals** (e.g., "Team A — Net 68"),
  never individual hole breakdowns until the group submits.
- **Submission locks a group.** One player in the group submits on behalf of all.
  Scores become posted and visible at that point.
- **Team scorecard builds progressively.** As each playing group submits, their
  players' rows populate on the team card. Rows for unsubmitted players show "In play".

---

## New Scoring Type

| Field | Value |
|---|---|
| `format_category` | `team` |
| `format_subtype` | `best_3_of_4` *(new enum value)* |
| `scoring_type` | `best_3_of_4_net` *(new enum value)* |
| Team size | 4 players per team |
| Playing group size | 2–4 players (cross-team, admin-assigned) |

Add to `TournamentScoringType`, `ScoringTypeLabels`, `ScoringTypeTeamSize`,
and `TEAM_SCORING_TYPES` in `packages/core/src/types/tournament.ts`.

---

## Database Schema

### New Tables

#### `tournament_playing_groups`
Represents one tee time / playing group on the course.

```sql
CREATE TABLE public.tournament_playing_groups (
  id              uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  tournament_id   uuid NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  round_id        uuid NOT NULL REFERENCES public.tournament_rounds(id) ON DELETE CASCADE,
  tee_time        time,                        -- display only, nullable
  starting_hole   integer DEFAULT 1,           -- 1 or 10 for shotgun, etc.
  is_submitted    boolean NOT NULL DEFAULT false,
  submitted_at    timestamptz,
  submitted_by    uuid REFERENCES public.players(id),
  created_at      timestamptz DEFAULT now(),
  UNIQUE(round_id, tee_time, starting_hole)    -- prevents duplicate group assignments
);
```

#### `tournament_playing_group_players`
Which players are in which group. Denormalizes `team_id` for query efficiency.

```sql
CREATE TABLE public.tournament_playing_group_players (
  id          uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  group_id    uuid NOT NULL REFERENCES public.tournament_playing_groups(id) ON DELETE CASCADE,
  player_id   uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  team_id     uuid REFERENCES public.tournament_teams(id), -- denormalized
  UNIQUE(group_id, player_id),
  UNIQUE(round_id, player_id)  -- one group per player per round (enforced via trigger or app)
);
```

### Modified Tables

#### `tournament_scores` — add `playing_group_id`
```sql
ALTER TABLE public.tournament_scores
  ADD COLUMN playing_group_id uuid REFERENCES public.tournament_playing_groups(id);
```

Score rows written per player per hole (not per team). One row per player with
`hole_scores` JSONB populated at submission time (full 18-hole object).

### Score Storage — Two Phases

**During the round (live entry):**
One summary row per player, written on first score entry and updated as holes come in.
`hole_scores` JSONB is updated incrementally as each hole is entered.

```json
{
  "tournament_id": "...",
  "round_id": "...",
  "player_id": "...",
  "team_id": "...",
  "playing_group_id": "...",
  "hole_number": null,
  "gross_score": 42,
  "net_score": 36,
  "hole_scores": { "1": 5, "2": 4, "3": 6 },
  "is_submitted": false
}
```

**After group submit:**
Same row, `is_submitted` flipped to true, `hole_scores` complete for all 18 holes,
`gross_score` and `net_score` finalized.

```json
{
  ...
  "hole_scores": { "1": 5, "2": 4, ..., "18": 4 },
  "gross_score": 84,
  "net_score": 72,
  "is_submitted": true
}
```

Hole scores are gross per hole. Net per hole is computed at read time using the
player's course handicap + stroke index for the course.

This means `upsert_b3o4_hole_score(p_group_id, p_player_id, p_hole, p_gross)`
is the primary write RPC called on every score entry, updating `hole_scores` JSONB
in place. The Realtime subscription on the row fires for all group members.

---

## New RPCs

### Admin RPCs

#### `create_playing_group(p_tournament_id, p_round_id, p_tee_time, p_starting_hole)`
Creates a playing group. Returns `group_id`.

#### `assign_player_to_group(p_group_id, p_player_id)`
Adds a player to a group. Validates player is enrolled in the tournament and not
already assigned to another group in this round. Returns error if already assigned.

#### `get_playing_groups(p_tournament_id, p_round_id)`
Returns all playing groups with their players (name, team, index) and submission
status. Used by admin tee sheet builder.

#### `remove_player_from_group(p_group_id, p_player_id)`
Removes a player from a group (admin only, only if group not yet submitted).

### Player-Facing RPCs

#### `upsert_b3o4_hole_score(p_group_id, p_player_id, p_hole, p_gross)`
Called on every score entry (any group member can call for any player in the group).
- Validates caller is a member of the group
- Validates group is not yet submitted
- Upserts the player's summary row, merging `p_hole → p_gross` into `hole_scores` JSONB
- Updates running `gross_score` total
- Triggers Realtime broadcast to all subscribers on this group's channel

#### `submit_playing_group(p_group_id)`
- Validates caller is in the group
- Validates all players in the group have all 18 holes scored
- Finalizes `gross_score` and `net_score` on each player's row
- Marks group `is_submitted = true`, sets `submitted_at` + `submitted_by`
- Idempotent — safe to call twice (returns success if already submitted)

#### `get_playing_group_scorecard(p_group_id)`
Returns group players + scores. Visibility rules:
- If group `is_submitted`: return full hole-by-hole for all players
- If not submitted AND caller is in the group: return full hole-by-hole (live entry)
- If not submitted AND caller is NOT in the group: return only gross/net totals (no holes)

#### `get_team_scorecard_b3o4(p_team_id, p_round_id)`
Returns all 4 team members with their per-hole nets and the throw-out flag per hole.
Only includes players whose playing group has submitted. Unsubmitted players return
`{ player_id, player_name, status: "in_play", hole_scores: null }`.

Per-hole throw-out logic:
```
For each hole 1–18:
  nets = [p1_net, p2_net, p3_net, p4_net]  (null if player not submitted)
  submitted_nets = nets.filter(n => n != null)
  if submitted_nets.length < 2: hole_team_score = null  (not enough data)
  else: throw_out = max(submitted_nets)  -- flag whichever player has this net
        hole_team_score = sum(submitted_nets) - throw_out
```

#### `get_b3o4_leaderboard(p_tournament_id, p_round_id)`
Returns team standings. For each team:
- `team_name`
- `players_submitted` count (0–4)
- `gross_total` (sum of submitted players' gross)
- `net_total` (sum of submitted players' net)
- `team_score` (sum of best-3-of-4 net per hole, for submitted players only)
- `holes_complete` (how many holes all 4 players have submitted for)
- `status`: `"complete"` | `"in_progress"` | `"not_started"`

Teams with `status = "complete"` are ranked by `team_score`. In-progress teams
show live gross/net totals but are marked as in-progress on the board.

---

## Admin Workflow

### Tournament Setup
1. Create tournament — select format `Best 3 of 4 Best Ball`, team size 4
2. Add all players to tournament
3. Create teams of 4 (drag-and-drop or auto-assign)
4. Create round(s)

### Tee Sheet Builder (new admin page)
`/admin/tournaments/:id/rounds/:roundId/tee-sheet`

- Left panel: unassigned players (name + team + index)
- Right panel: playing groups (each group shows tee time, starting hole, 2–4 player slots)
- Admin drags players into groups or uses "Auto-assign" which distributes players
  such that no two teammates are in the same group
- Validation: warns if any group has two players from the same team
- Publish button makes groups visible to players

### Score Monitoring (admin)
- Admin sees all scores in real time (no privacy restriction for admins)
- Can see which groups have submitted vs still playing
- Can manually mark a group submitted if there's a device issue

---

## Player/Mobile Workflow

### Playing Group Scorecard (score entry)
Route: `/tournament/:id/round/:roundId/group/:groupId`

**Any player in the group can enter scores for anyone in the group.**
This matches the physical scorecard model — whoever has the app open is the scorer,
but anyone can pick it up and continue.

- Shows all players in the group (name + team + course handicap)
- 18-hole scorecard grid — player rows, hole columns
- Any group member can tap any cell and enter/edit a gross score
- Net computed live per hole (gross − strokes given, using stroke index)
- Running gross/net totals shown at right
- **Scores are written to DB as entered** (not held locally until submit) so all
  group members see the same live state via Supabase Realtime subscription
- **Submit button** appears when all 18 holes have gross scores for all players
- On submit: confirmation dialog → calls `submit_playing_group` RPC → locked
- After submit: all cells read-only, scores visible to the rest of the field

### Real-time Sync
All devices viewing the same `group_id` scorecard subscribe to the same
Supabase Realtime channel on `tournament_scores` filtered by `playing_group_id`.
Any score entered on one device appears on all others within ~1 second.
This is the same pattern used in the existing `ScoringScreen.js` match scoring flow.

### Team Scorecard (read-only view)
Route: `/tournament/:id/round/:roundId/team/:teamId`

- 4-row grid (one per team member), 18 columns
- After each group submits, that player's row populates
- Unsubmitted rows show "In play..." with spinner
- Each cell shows net score
- Throw-out score per hole highlighted in gray / strikethrough
- Bottom row: per-hole team total (sum of 3 active nets)
- Right column: player total net, total gross, total team score

### Leaderboard (tournament tab, existing page updated)
- Adds handler for `scoring_type === 'best_3_of_4_net'`
- Shows team rows, sorted by `team_score`
- Columns: Rank | Team | Score | Submitted (e.g., "3 of 4")
- Expandable row shows each player's gross/net total (no hole-by-hole here)

---

## Web Components

| Component | Type | Notes |
|---|---|---|
| `TeeSheetBuilder.tsx` | New page | Admin drag-and-drop group builder |
| `PlayingGroupScorecard.tsx` | New page | Hole-by-hole entry + submit |
| `TeamScorecardB3O4.tsx` | New component | 4-player net grid + throw-out |
| `TournamentLeaderboard.tsx` | Modified | Add `best_3_of_4_net` case |
| `TournamentForm.tsx` | Modified | Add new scoring type + subtype to dropdowns |
| `BasicsStep.tsx` | Modified | Same |

---

## Mobile Components

| Component | Type | Notes |
|---|---|---|
| `PlayingGroupScorecardScreen.js` | New screen | Mirrors web score entry flow |
| `TeamScorecardB3O4Screen.js` | New screen | Team net grid with throw-out |
| `TournamentDetailsScreen.js` | Modified | Add routing to new screens |

---

## Migration Files

In order:

1. `YYYYMMDD_b3o4_enums.sql`
   - Add `best_3_of_4` to `tournament_format_subtype` enum
   - Add `best_3_of_4_net` to scoring type (if enum) or update constraint

2. `YYYYMMDD_tournament_playing_groups.sql`
   - Create `tournament_playing_groups` table
   - Create `tournament_playing_group_players` table
   - RLS: select for authenticated, insert/update via SECURITY DEFINER RPCs only

3. `YYYYMMDD_tournament_scores_playing_group.sql`
   - Add `playing_group_id` FK to `tournament_scores`

4. `YYYYMMDD_playing_group_rpcs.sql`
   - `create_playing_group`
   - `assign_player_to_group`
   - `remove_player_from_group`
   - `get_playing_groups`

5. `YYYYMMDD_playing_group_submit_rpc.sql`
   - `submit_playing_group`

6. `YYYYMMDD_b3o4_read_rpcs.sql`
   - `get_playing_group_scorecard`
   - `get_team_scorecard_b3o4`
   - `get_b3o4_leaderboard`

---

## Open Questions

1. **Tiebreak on throw-out**: If two players tie for the worst net on a hole, which
   score is thrown out? Suggested: it doesn't matter (same value), but the UI should
   mark only one — lowest handicap player keeps their score (i.e., higher handicap
   player's score is the nominal throw-out).

2. **Partial rounds**: If a player DNFs (did not finish), how are their holes treated?
   Missing holes = no score contributed. If all 4 players DNF a hole, team score for
   that hole is null.

3. **9-hole variant**: Does this league ever run 9-hole Best 3 of 4? The scoring type
   can support it via the existing `hole_count` field in individual config — worth
   confirming now vs adding later.

4. **Playing group size**: Confirmed all groups are cross-team (no two teammates
   together). Group size can be 2–4 depending on field size. The RPC and UI should
   support any size, but validation warns if a group has fewer than 2 players.

5. **Score entry device**: ✅ Resolved — any player in the group can enter or edit
   anyone's gross scores. Scores sync in real time via Supabase Realtime so all
   group members see the same live state. Submit locks the card for everyone.

---

## Build Order (suggested)

1. DB migrations (enums → tables → RPCs) — can be done and tested in Supabase first
2. Core types update (scoring type, labels, team size map)
3. Admin tee sheet builder (creates and publishes playing groups)
4. Playing group scorecard — score entry + submit (web first, then mobile)
5. Team scorecard B3O4 component
6. Leaderboard handler for new scoring type
7. Tournament form updates (dropdowns, validation)
