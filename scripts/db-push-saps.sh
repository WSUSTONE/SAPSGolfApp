#!/usr/bin/env bash
# Apply pending migrations to the linked SAPS project. With --seed, also load
# SAPS reference data (courses, tees, course_data); the seed files are
# idempotent, so --seed is safe to re-run.
#
# Usage: scripts/db-push-saps.sh [--seed]
#   --seed requires DATABASE_URL (Supabase dashboard -> Connect -> Session pooler).
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

./scripts/db-push-generic.sh

if [[ "${1:-}" == "--seed" ]]; then
  if [[ -z "${DATABASE_URL:-}" ]]; then
    echo "ERROR: --seed requires DATABASE_URL."; exit 1
  fi
  for f in supabase/seed/saps/*.sql; do
    echo "Seeding $(basename "$f")..."
    psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -f "$f"
  done
fi
