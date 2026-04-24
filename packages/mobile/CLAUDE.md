# Mobile Package — Agent Context

React Native (Expo) app for SAPS Golf. iOS + Android via EAS Build.

## Release Workflow

Releases are managed by scripts in `scripts/`. The flow is:

1. **Generate release notes** — reads conventional commits since last git tag,
   filters to mobile-relevant scopes, writes/prepends to `CHANGELOG.md`
2. **Bump version** — updates `package.json`, commits `CHANGELOG.md` + `package.json` together
3. **Create git tag** — `v{version}` tag marks the release boundary for future notes
4. **EAS build** — submits to Expo Application Services

### Scripts

| Command | What it does |
|---|---|
| `npm run release:notes:preview` | Preview release notes without writing anything |
| `npm run release:notes` | Generate + write CHANGELOG.md (no version bump or build) |
| `npm run release` | Full release: patch bump + notes + EAS production (both platforms) |
| `npm run release:android` | Production Android only |
| `npm run release:ios` | Production iOS only |
| `npm run release:test` | Testing profile build |
| `npm run bump:patch` | Bump version + generate notes + tag (no EAS build) |
| `npm run bump:minor` | Same, minor bump |
| `npm run bump:major` | Same, major bump |

### release.sh arguments
```bash
bash scripts/release.sh [profile] [platform] [bump-type]
# e.g. bash scripts/release.sh production android minor
```

### Key script files
- `scripts/generate-release-notes.js` — commit parser and CHANGELOG writer
- `scripts/bump-version.js` — version bump, calls generator, commits, tags
- `scripts/release.sh` — wrapper: pre-flight check + bump + EAS build

### Conventional commit scopes included in release notes
Commits are included when scope contains `mobile` or `core`.
Web-only commits (`feat(web): ...`) are excluded.
Unscoped commits are included as "Other Changes."

## Version

Current version is in `package.json`. The git tag `v{version}` is created by
`bump-version.js` and defines the "since" boundary for the next set of release notes.

## Tests

```bash
npm test
```

Jest config: `jest.config.js`
Test files: `src/__tests__/*.test.js`

Covers:
- `scoringUtils.js` — `calcStrokeCounts`, `computeMatchResult` (30 tests)
- `dateUtils.js` — all 9 date utility functions (63 tests)

## Scoring Architecture

### Hole score storage
The `public.scores` table uses **positional** columns 1–9, not course hole numbers.
- Front nine: course hole N = positional slot N (no change)
- Back nine: course hole N = positional slot N−9 (e.g. hole 10 → slot 1)

`ScoringScreen.js` uses `toPositionalHole(holeNum)` before every `update_player_score` RPC call.

### Match result calculation
`src/utils/scoringUtils.js` exports `computeMatchResult` — the single source of truth
for SAPS match scoring (stroke allocation, hole points, gross totals, 3-point bonus).
`ScoringScreen.js` calls this at round completion. Same logic as the web's `@saps-golf/core`.

### Save flow
1. Score change → 400ms debounce → `update_player_score` RPC
2. On RPC failure → enqueue to AsyncStorage
3. Every 5s connectivity poll → `flushQueue()` retries queued saves
4. On "Save & Exit" → flush pending debounce + flush queue before closing

## Key Files

| File | Purpose |
|---|---|
| `src/screens/ScoringScreen.js` | Match scoring UI and save logic |
| `src/utils/scoringUtils.js` | Pure scoring math (extracted for testability) |
| `src/utils/dateUtils.js` | Date/time formatting utilities |
| `src/config/supabase.js` | Supabase client setup |
| `app.config.js` | Expo config, reads version from package.json |
| `CHANGELOG.md` | Auto-generated release notes (do not edit manually) |
