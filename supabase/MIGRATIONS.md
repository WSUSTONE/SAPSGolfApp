# Database migrations

## Layout

| Path | What it is | Applied by |
| --- | --- | --- |
| `supabase/migrations/` | Schema changes, in version order | `supabase db push` (tracked in `supabase_migrations.schema_migrations`) |
| `supabase/seed/saps/` | SAPS reference data: courses, tees, `course_data` | `scripts/db-push-saps.sh --seed`, and `supabase db reset` locally |
| `supabase/scripts/` | One-off data fixes, backfills, imports, per-project setup (e.g. `cron_jobs.template.sql`) | Run by hand with `psql`, once |
| `supabase/migrations_archive/` | Every migration from before the baseline | Never. Kept for history only |

`20261110000000_baseline.sql` is a `supabase db dump` of production on 2026-11-10 and
is the starting point for every database. `20261110000001_baseline_auth_storage.sql`
adds what that dump leaves out: the `auth.users` trigger, storage buckets and storage
policies.

The schema is league-neutral; SAPS-specific data lives in `seed/saps/`. A new league
gets a new Supabase project, `scripts/db-push-generic.sh`, and its own seed folder.

## Making a schema change

1. `supabase migration new <short_snake_case_name>` creates `supabase/migrations/<timestamp>_<name>.sql`.
2. Write the change. Make it safe to run once on a database that has every earlier migration.
   For functions, use `CREATE OR REPLACE FUNCTION` (or `DROP FUNCTION` first if the return type changes).
3. Test locally: `supabase db reset` rebuilds from the baseline plus every migration and loads the seed.
4. Merge, then apply: `supabase db push` (or `scripts/db-push-saps.sh`).

Rules:
- Never paste a migration into the dashboard SQL editor. Anything applied that way isn't
  recorded, and the folder stops matching production.
- Never edit a migration that has already been pushed; add a new one.
- Data changes (backfills, repairs, imports) are not migrations; put them in `supabase/scripts/`.
- CI (`.github/workflows/migrations.yml`) runs `scripts/check-migrations.sh` (names and unique
  versions) and `supabase db reset` on every PR that touches `supabase/`.

## Local setup

`supabase/config.toml` is gitignored. To load the SAPS seed on `supabase db reset`, set:

```toml
[db.seed]
enabled = true
sql_paths = ["./seed/saps/*.sql"]
```

## Checking for drift

`supabase db diff --linked` shows anything in production that isn't in the migrations.
It should be empty.
