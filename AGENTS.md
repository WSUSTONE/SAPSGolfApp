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

### Database Rules

- Every schema change gets a migration created with `supabase migration new <name>` (14-digit timestamp version). Rules: `supabase/MIGRATIONS.md`
- Apply migrations only with `supabase db push`, never the dashboard SQL editor
- One-off data fixes/backfills go in `supabase/scripts/`, not `supabase/migrations/`
- RPCs that write shared data must use `SECURITY DEFINER` to bypass RLS
- Always add `GRANT EXECUTE ON FUNCTION ... TO authenticated`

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
