# SAPS Golf App Agent Guidelines

This file extends the base agent guidelines from [../AGENTS.md](../AGENTS.md) with SAPS Golf App-specific rules.

## Base Guidelines

First, follow all rules from the base AGENTS.md file at `../AGENTS.md`.

## SAPS Golf App Specific Rules

**Phase: production**

### Project Structure

This is a monorepo with the following structure:
```
packages/
  mobile/   React Native (Expo) iOS + Android app
  web/      Vite + React web app (Netlify)
  core/     Shared TypeScript types, services, utilities
supabase/
  migrations/   DB schema, applied with `supabase db push` (see supabase/MIGRATIONS.md)
  seed/saps/    SAPS reference data
  migrations_archive/  Pre-baseline history, never applied
scripts/        Repo-level utilities
```

### Database Schema Reference

When working with database-related tasks, always reference the schema documentation at:
`packages/core/docs/db-schema.md`

This is the single source of truth for the database schema. If you make schema changes, update this file.

### Commit Convention

Use conventional commits: `feat(mobile): ...`, `fix(core): ...`, `chore: ...`

Common scopes: `mobile`, `web`, `core`, `mobile,web`, `core,mobile`

### Database Changes

Production is Supabase project `sqqpnlotyyootgdjzqkz`. `supabase/migrations/` must always
match what production has applied; `supabase migration list` should show local = remote.
Details and the league settings keys: `supabase/MIGRATIONS.md`.

**Schema change** (tables, columns, functions, policies, grants):
1. Branch from an up-to-date `master`.
2. `supabase migration new <short_snake_case_name>`, then write the SQL in the new file.
   To change an existing function, start from its latest definition (newest migration that
   defines it, else `20261110000000_baseline.sql`) and use `CREATE OR REPLACE FUNCTION`.
3. Check locally: `./scripts/check-migrations.sh`, then `supabase db reset` (needs Docker).
4. Update `packages/core/docs/db-schema.md`, and regenerate `packages/core/src/types/supabase.ts`
   from the migrations, not from production: CI's Migrations job fails if the committed file differs. With Docker,
   `supabase db reset` then `supabase gen types typescript --local --schema public > packages/core/src/types/supabase.ts`.
   Without Docker, push the PR and use the `generated-types` artifact from the failed Migrations run.
5. Open a PR. CI checks migration names and rebuilds the database from scratch.
6. After merge, from a `master` checkout: `supabase db push --dry-run`, then `supabase db push`.
   If the CLI fails with "login role status 403", `export SUPABASE_DB_PASSWORD=...` first.
7. Confirm `supabase migration list` shows the new version on both sides.

**Data change** (backfill, repair, import, one-off fix):
- Write it as `supabase/scripts/<YYYYMMDD>_<name>.sql`, safe to re-run, inside `BEGIN; ... COMMIT;`.
- Run it once against production with `psql`, and commit the script as a record. It is not a migration.

**League rule change** (index multiplier, best-N, 9-hole cap, timezone, default tees):
- Rules live in `public.leagues.config` (row `slug = 'saps'`), not in function bodies.
- To change a value: update that row with a script as above, and update `supabase/seed/saps/league.sql` to match.
- To add a rule: a migration that reads it with `league_setting_int/numeric/text(path, default)`,
  where the default is the current behaviour, plus the key in `league.sql` and `MIGRATIONS.md`.

**Reference data** (courses, tees, `course_data`): edit `supabase/seed/saps/courses.sql`, and apply the
same change to production with a script.

**Never:**
- Change the schema from the dashboard SQL editor.
- Edit a migration that has already been pushed.
- Run anything in `supabase/migrations_archive/`.
- Commit keys or passwords.

**Function rules:**
- RPCs that write shared data must use `SECURITY DEFINER` to bypass RLS.
- Always add `GRANT EXECUTE ON FUNCTION ... TO authenticated`.
- Admin checks use `public.is_admin(player_id)` via `player_auth_mappings`; `is_admin()` with no args checks the JWT role.

### Critical: Scores Table Positional Columns

`public.scores` stores hole scores as positional slots **always numbered 1–9**, regardless of whether the match is front or back nine:
- `p_hole1`–`p_hole9` = player scores (positional, not course hole numbers)
- `o_hole1`–`o_hole9` = opponent scores
- Back nine: course hole 10 → `p_hole1`, hole 11 → `p_hole2`, etc.

**Never pass course hole numbers (10–18) directly to `update_player_score`.**
Use `toPositionalHole(n)` in `ScoringScreen.js` which subtracts 9 for back nine.

### Mobile Release Process

```bash
cd packages/mobile

# Preview what the release notes will say
npm run release:notes:preview

# Full production release (patch bump + notes + EAS build, both platforms)
npm run release

# Platform-specific
npm run release:android
npm run release:ios

# Testing build
npm run release:test

# Just bump version + generate notes (no build)
npm run bump:patch
```

### Key Patterns

- `computeMatchResult()` in `packages/mobile/src/utils/scoringUtils.js` is the single source of truth for SAPS match scoring on mobile
- Supabase generated types: `packages/core/src/types/supabase.ts`
- Score saves use a 400ms debounce → AsyncStorage queue fallback → 5s flush retry loop

### Testing

```bash
cd packages/mobile && npm test   # 93 tests: scoring + date utilities
cd packages/core && npm test     # TypeScript score calculation tests
```
