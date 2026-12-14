#!/usr/bin/env bash
# LOCAL ONLY. Stops the app and the local Supabase (data is kept; `supabase stop --no-backup` drops it).
cd "$(dirname "$0")/.."
docker compose -f docker-compose.local.yml down
supabase stop
