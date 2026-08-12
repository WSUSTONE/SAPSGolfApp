# TODO / Known Gaps

## Course importer drops gender and par (found 2026-08-12)

The golfcourseapi.com importer discards two fields it already receives, and a
third is derivable. Root cause of several data defects found while auditing the
Heron Lakes and Bandon tee data.

Verified API tee payload (identical from `/v1/search` and `/v1/courses/{id}`):

```
tee_name, course_rating, slope_rating, total_yards,
total_meters, number_of_holes, par_total, holes[{par, yardage, handicap}]
```

### Per-nine ratings are NOT available — do not build an import path
`front_course_rating` / `front_slope_rating` / `back_*` do not exist in the API
under any endpoint. `front_nine_slope`, `front_nine_rating`, `back_nine_slope`,
`back_nine_rating` must always be entered by hand from the scorecard or USGA
listing. 27 of 59 tees currently have them NULL — everything except the
hand-written Heron Lakes 2026 migrations.

Consequence: `getNineHoleTeeData` (`packages/core/src/utils/nineHoleHandicapUtils.ts`)
falls back to the 18-hole slope for those tees. That is approximately right —
a nine-hole slope is close to the 18-hole slope — but it is still a fallback.
(It previously halved the slope, which was ~50% too low; fixed 2026-08-12.)

### 1. Gender is discarded
The API returns `tees.male[]` and `tees.female[]` as separate arrays.
`packages/core/src/services/admin/courseImport.ts:86` flattens both and never
sets the `gender` column. Aspen Lakes shows the loss: `WHITE 71.4/131` is the
male tee, `RED 72.6/128` is the female tee, both stored with `gender = NULL`.
This is the same ambiguity that caused men's/women's tees on the same course to
be indistinguishable at Heron Lakes.

### 2. `par_total` is discarded
The API returns it per tee and it genuinely varies (Aspen male tees run
72,72,72,72,72,72,72,71,70; female 77,75,73,72,72). `upsert_course_tee` accepts
only `p_slope` and `p_rating`, so par is never written and the row keeps a
default 36/36/72.

Likely origin of the par-71 defect on Bandon Trails, Old Macdonald and Pacific
Dunes, which sit at `par_front 36 / par_back 36 / par_total 71` while their hole
data sums to 71 with an uneven nine split.

### 3. `par_front` / `par_back` are derivable but defaulted
Each entry in `holes[]` carries `par`, so the two nine-hole pars can be summed
exactly instead of defaulting to 36/36.

### Work required
- Add `p_gender`, `p_par_front`, `p_par_back`, `p_par_total` to
  `upsert_course_tee` (migration).
- Map them in `courseImport.ts` (`ApiTeeBox` type in
  `packages/core/src/api/golfCourse.ts` needs `par_total`; note `id` is typed
  `number` but the API returns a string like `mzeb4w4z`).
- Update the tee-selection UI so male BLUE and female BLUE are distinguishable
  when choosing which tees to import.
- Backfill par for the existing par-71 courses from their hole data.

## Scoring types with incomplete implementation (found 2026-08-11)

Audited `packages/web/src/pages/admin/TournamentScores.tsx` score entry against
all `TournamentScoringType` values (`packages/core/src/types/tournament.ts:6-18`).

### `step_away_scramble` ("Step Away Scramble")
Mechanically a scramble (one team ball per hole), but it's missing from every
`isScrambleTeam` / `scrambleTeamTypes` check in the codebase, so it currently
falls through to per-player individual entry instead of one shared team score.
Same omission repeated identically in all of these — fix must touch all of them
consistently (add `step_away_scramble` alongside `scramble_2`/`scramble_4`/`scramble_6`):

- `packages/web/src/pages/admin/TournamentScores.tsx` (isScrambleTeam, isScrambleTeamType)
- `packages/web/src/pages/TournamentScorecardViewer.tsx:55-57`
- `packages/web/src/pages/TeamScorecard.tsx:116`
- `packages/web/src/pages/TournamentDetails.tsx:162-164`
- `packages/web/src/pages/admin/TournamentForm.tsx:388,621-623`
- `packages/web/src/pages/admin/TournamentRounds.tsx:736-738`
- `packages/web/src/pages/admin/tournament-form/BasicsStep.tsx:68-70`
- `packages/web/src/pages/tournament-details/TournamentRoundsTab.tsx:54-55`
- `packages/web/src/components/TournamentLeaderboard.tsx:236`

### `stableford_2` / `stableford_4` / `horse_race`
Defined in `TournamentScoringType` + `ScoringTypeLabels` and included in
`TEAM_SCORING_TYPES`, but have **zero implementation** anywhere else in the
codebase — no scoring/points math, no leaderboard, no mobile support, no SQL.
Currently selectable in `TournamentForm`'s scoring type dropdown but functionally
a dead end (falls back to generic per-player net/gross entry with no matching
leaderboard/aggregation logic downstream).

Needs either:
1. Real scoring engines built (stableford points calc; horse-race hole-by-hole
   match/elimination model), or
2. Hide from the `TournamentForm` scoring type dropdown until implemented.

### Mobile scoring-type string mismatch
`packages/mobile/src/components/golf/TournamentLeaderboard.js:17` hardcodes a
different, inconsistent set of scoring-type strings (`'combined_net'`,
`'combined_gross'`, `'best_ball'`, `'scramble'`, `'team_cup'`, `'best_3_of_4'`)
that don't match the canonical `TournamentScoringType` union in
`packages/core/src/types/tournament.ts`. Worth reconciling — unclear if this is
legacy/dead code or actively affecting the mobile leaderboard.
