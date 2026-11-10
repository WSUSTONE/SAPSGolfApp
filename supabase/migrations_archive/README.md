# Archived migrations (not applied)

Everything in `supabase/migrations/`, `supabase/migrations/saps/`, `packages/core/migrations/`
and the stray `.sql` files at the repo root before the 2026-11-10 baseline. These files are
kept for history only: the CLI never reads this folder, and nothing here should be run.

Production's schema on 2026-11-10 is captured in
`supabase/migrations/20261110000000_baseline.sql`. Some files here were never applied to
production, or were later changed in the SQL editor. Treat the baseline as the source of
truth, not these files.
