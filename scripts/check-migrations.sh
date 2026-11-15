#!/usr/bin/env bash
# Fails if supabase/migrations contains anything other than uniquely versioned
# `<14-digit timestamp>_<name>.sql` files (the format `supabase migration new` creates).
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../supabase/migrations"

status=0
for entry in *; do
  if [[ -d "$entry" ]]; then
    echo "ERROR: subdirectory not allowed in supabase/migrations: $entry"; status=1
  elif [[ ! "$entry" =~ ^[0-9]{14}_[a-z0-9_]+\.sql$ ]]; then
    echo "ERROR: bad migration name: $entry (create migrations with: supabase migration new <name>)"; status=1
  fi
done

dupes=$(ls -- *.sql | cut -c1-14 | sort | uniq -d)
if [[ -n "$dupes" ]]; then
  echo "ERROR: duplicate migration versions: $dupes"; status=1
fi

[[ $status -eq 0 ]] && echo "OK: $(ls -- *.sql | wc -l | tr -d ' ') migrations, all uniquely versioned."
exit $status
