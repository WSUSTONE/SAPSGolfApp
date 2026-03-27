#!/usr/bin/env bash
# =============================================================================
# db-push-generic.sh
# Applies the generic migrations to a linked Supabase project.
# Run this when setting up a new league's database from scratch.
#
# Usage:
#   supabase link --project-ref <your-project-ref>
#   ./scripts/db-push-generic.sh
# =============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(dirname "$SCRIPT_DIR")"

echo "Pushing generic migrations..."
cd "$REPO_ROOT"
supabase db push

echo "Done. Generic schema is up to date."
