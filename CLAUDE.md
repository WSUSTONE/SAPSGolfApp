# SAPS Golf App — Agent Context

Before anything else, read and follow [AGENTS.md](AGENTS.md), which in turn extends the
base rules at `../AGENTS.md` (one level up, outside this repo). Those files set
communication style and safety rules (confidence tagging, challenge-first, no filler
agreement, git/DB safety) that apply on top of everything below.

SAPS Golf is a private golf league management platform. It handles match play scoring,
handicap index tracking, team standings, tee sheets, tournaments, and push notifications.

## Monorepo Structure

```
packages/
  mobile/   React Native (Expo) iOS + Android app
  web/      Vite + React web app (Netlify)
  core/     Shared TypeScript types, services, and utilities
supabase/
  migrations/   All DB schema changes, applied with `supabase db push` (see supabase/MIGRATIONS.md)
  seed/saps/    SAPS reference data (courses, tees, course_data)
  migrations_archive/  Pre-baseline history, never applied
  functions/    Edge functions
scripts/        Repo-level utility scripts
```

## Technology Stack

- **Database**: Supabase (PostgreSQL) with Row-Level Security
- **Auth**: Supabase Auth
- **Mobile**: Expo SDK 58, React Native 0.88, EAS Build/Submit/Update
- **Node**: 24 with npm 11 (`.nvmrc`). npm 10 rejects the mobile lockfile's dependency overrides.
- **Web**: Vite, React, Netlify
- **Core**: TypeScript shared between web and mobile

## Key Conventions

### Commits
Use conventional commits: `feat(mobile): ...`, `fix(core): ...`, `chore: ...`
Scopes: `mobile`, `web`, `core`, or combinations like `mobile,web`

### Database Migrations
Step-by-step flow for schema, data and league-rule changes: "Database Changes" in
[AGENTS.md](AGENTS.md). Full rules: `supabase/MIGRATIONS.md`.
- Create every schema change with `supabase migration new <name>` (14-digit timestamp version)
- Apply only with `supabase db push`; never paste migrations into the dashboard SQL editor
- One-off data fixes, imports and backfills go in `supabase/scripts/`, not migrations
- Use `CREATE OR REPLACE FUNCTION` with `SECURITY DEFINER` for RPCs that bypass RLS
- Always `GRANT EXECUTE ON FUNCTION ... TO authenticated`

### Scores Table
The `public.scores` table stores per-hole scores using **positional columns** (always 1–9):
- `p_hole1`–`p_hole9` = player scores
- `o_hole1`–`o_hole9` = opponent scores
- `id` = `player_matches.id` (one-to-one FK)

For back nine matches, course hole 10 → `p_hole1`, hole 11 → `p_hole2`, etc.
**Always convert course hole numbers to positional (1–9) before writing to this table.**

### RPC Pattern
Mobile and web both write scores via `update_player_score` RPC and read via
`get_player_match_scores` RPC. Both must be `SECURITY DEFINER` to bypass RLS on
the `scores` table. See `update_player_score` in `supabase/migrations/20261110000000_baseline.sql`.

## Mobile Release Process

See `packages/mobile/CLAUDE.md` for the full release workflow.

Quick reference:
```bash
cd packages/mobile
npm run release:notes:preview   # preview release notes without writing anything
npm run release                 # bump patch + generate notes + EAS production build (both platforms)
npm run release:android         # production Android only
npm run release:ios             # production iOS only
npm run release:test            # testing build
```

## Running Tests

```bash
# Mobile unit tests (pure functions — no device needed)
cd packages/mobile && npm test

# Core TypeScript tests
cd packages/core && npm test
```

## Supabase Types

Generated types live at `packages/core/src/types/supabase.ts`.
Regenerate after schema changes, from the migrations (CI's Migrations job fails if the committed file differs):
- With Docker: `supabase db reset`, then `supabase gen types typescript --local --schema public > packages/core/src/types/supabase.ts`
- Without Docker: push the PR and use the `generated-types` artifact from the failed Migrations run
