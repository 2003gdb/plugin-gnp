#!/usr/bin/env bash
# LOCAL ONLY. Wipes the LOCAL database, re-applies all migrations + seed.sql, reseeds, restarts the app.
set -euo pipefail
cd "$(dirname "$0")/.."
docker compose -f docker-compose.local.yml down 2>/dev/null || true
supabase db reset --local
exec scripts/local-up.sh
