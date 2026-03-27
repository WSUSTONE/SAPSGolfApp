#!/usr/bin/env bash
# =============================================================================
# db-push-saps.sh
# Applies generic migrations then SAPS-specific migrations to a linked project.
# Run this when setting up or updating the SAPS database.
#
# Usage:
#   supabase link --project-ref sqqpnlotyyootgdjzqkz
#   ./scripts/db-push-saps.sh
#
# Requires DATABASE_URL to be set for the direct psql connection used to apply
# the saps/ migrations (which are outside the Supabase CLI migrations path).
# Find it in: Supabase dashboard → Project Settings → Database → Connection string
# =============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(dirname "$SCRIPT_DIR")"
SAPS_MIGRATIONS="$REPO_ROOT/supabase/migrations/saps"

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "ERROR: DATABASE_URL is required."
  echo "  export DATABASE_URL=postgresql://postgres:<password>@db.<ref>.supabase.co:5432/postgres"
  exit 1
fi

echo "Step 1: Pushing generic migrations..."
cd "$REPO_ROOT"
supabase db push

echo "Step 2: Applying SAPS-specific migrations..."
for f in "$SAPS_MIGRATIONS"/*.sql; do
  echo "  Applying $(basename "$f")..."
  psql "$DATABASE_URL" -f "$f"
done

echo "Step 3: Applying SAPS course data..."
for f in "$SAPS_MIGRATIONS/course-data"/*.sql; do
  echo "  Applying $(basename "$f")..."
  psql "$DATABASE_URL" -f "$f"
done

echo "Done. SAPS schema and course data are up to date."
