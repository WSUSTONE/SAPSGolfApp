#!/usr/bin/env bash
# Apply pending migrations in supabase/migrations to the linked Supabase project.
# On a brand-new project this builds the full schema from the baseline.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

./scripts/check-migrations.sh
supabase db push

echo "Done. Schema is up to date."
