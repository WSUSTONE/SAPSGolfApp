# Integration tests (season simulation)

End-to-end tests that drive the real system the way the web and mobile apps do:
real users signed in with passwords, calling the same core services and database
functions, against a throwaway local Supabase built from every migration plus the
SAPS seed. They check permissions (RLS and admin checks) as well as results.

| File | Covers |
|---|---|
| `draft.int.test.ts` | Scheduling, shuffle, start, captains picking on their own turn, refused out-of-turn picks, undo, completion, rosters |
| `season.int.test.ts` | Classic and 9 and 9 seasons: round-robin schedule, true-up (tees and handicaps), hole-by-hole scores, match completion with points checked against core scoring, best-4 team standings, absences, 9 and 9 weekly sync/finalize, season finalize and season-end indexes |

They are **not** part of `npm test`. CI runs them in the **Integration** workflow on
every PR and push to master, nightly, and on demand (Actions → Integration → Run workflow).

## Running locally

Needs Docker (Colima or Docker Desktop) and the Supabase CLI.

```bash
# from the repo root
supabase start -x studio,imgproxy,mailpit,edge-runtime,logflare,vector,realtime,postgres-meta,supavisor
supabase db reset          # fresh database from the migrations
for f in supabase/seed/saps/*.sql; do docker exec -i supabase_db_saps-golf-app psql -U postgres -q < "$f"; done

eval "$(supabase status -o env | grep -E '^(API_URL|ANON_KEY|SERVICE_ROLE_KEY)=')"
cd packages/core
SUPABASE_URL=$API_URL SUPABASE_ANON_KEY=$ANON_KEY SUPABASE_SERVICE_ROLE_KEY=$SERVICE_ROLE_KEY npm run test:integration
```

If your `supabase/config.toml` already points the seed at `./seed/saps/*.sql`,
`supabase db reset` loads it and the `docker exec` line isn't needed.

The suite refuses to run against anything but `127.0.0.1`/`localhost`: it
deactivates every player and creates seasons, users and drafts.

## Writing tests

- Use `createUser()` from `helpers.ts` for anyone who acts; its auth id differs from
  the player id, as it does for most real accounts.
- Act through the user's own `client` (or a core service built on it). The
  `service` client is for setup only: inserting reference rows, reading results.
- Prefer checks the apps would notice: what a board lists, what a standing shows.
  The draft pool `picked_at` bug was caught that way after the SQL tests passed.
