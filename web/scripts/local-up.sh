#!/usr/bin/env bash
# LOCAL ONLY. One command: Supabase (full stack) + test agent + demo data + Next.js dev in Docker.
# Never talks to production: every URL below is 127.0.0.1 / the local containers.
set -euo pipefail
cd "$(dirname "$0")/.."

EMAIL="agente.local@example.test"
PASSWORD="prueba-local-123"
DB="supabase_db_plugin-gnp"
psql_local() { docker exec -i "$DB" psql -U postgres -d postgres -v ON_ERROR_STOP=1 -qtA "$@"; }

# Host port for the app: 3000, or 3100 when something else (e.g. a host `next dev`) already holds it.
if [ -z "${WEB_PORT:-}" ]; then
  WEB_PORT=3000
  if lsof -nP -iTCP:3000 -sTCP:LISTEN >/dev/null 2>&1 \
    && ! docker ps --format '{{.Names}} {{.Ports}}' | grep -q '^plugin-gnp-local-web-1 .*:3000->'; then WEB_PORT=3100; fi
fi
export WEB_PORT

docker info >/dev/null 2>&1 || { echo "Docker no esta corriendo." >&2; exit 1; }

# 1. Supabase: needs rest + auth + storage + studio running (a partial start is restarted).
if ! docker ps --format '{{.Names}}' | grep -q '^supabase_studio_plugin-gnp$' \
  || ! docker ps --format '{{.Names}}' | grep -q '^supabase_rest_plugin-gnp$'; then
  supabase stop >/dev/null 2>&1 || true
  supabase start -x edge-runtime,vector,imgproxy,logflare
fi

# 2. Env file for the container (git-ignored). Keys come from the local stack only.
eval "$(supabase status -o env 2>/dev/null | grep -E '^(API_URL|PUBLISHABLE_KEY|SECRET_KEY|SERVICE_ROLE_KEY)=')"
case "$API_URL" in http://127.0.0.1:*) ;; *) echo "API_URL no es local: $API_URL" >&2; exit 1 ;; esac
cat > .env.docker.local <<ENV
NEXT_PUBLIC_SUPABASE_URL=$API_URL
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$PUBLISHABLE_KEY
SUPABASE_SECRET_KEY=$SECRET_KEY
APP_URL=http://localhost:$WEB_PORT
KAPSO_API_KEY=
KAPSO_WEBHOOK_SECRET=
JOTFORM_API_KEY=
PORTAL_BACKEND_URL=
PORTAL_BACKEND_BYPASS_SECRET=
PORTAL_REQUIRE_MFA=false
ADMIN_USER_IDS=
ENV

# 3. Test agent (idempotent): auth user, then a finished profile so it lands in the CRM.
code=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API_URL/auth/v1/admin/users" \
  -H "apikey: $SERVICE_ROLE_KEY" -H "Authorization: Bearer $SERVICE_ROLE_KEY" \
  -H 'Content-Type: application/json' \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\",\"email_confirm\":true}")
case "$code" in 200|201|422) ;; *) echo "No se pudo crear el agente (HTTP $code)." >&2; exit 1 ;; esac
AGENT=$(psql_local -c "select id from auth.users where email = '$EMAIL'")
psql_local -c "update public.agents set name = 'Agente de Prueba', agent_type = 'agente', onboarding_step = 3 where id = '$AGENT'"
psql_local -v agent="$AGENT" < supabase/local/demo-data.sql >/dev/null

# 4. Next.js dev server in Docker.
docker compose -f docker-compose.local.yml up -d --build
echo "Esperando http://localhost:$WEB_PORT (la primera vez compila, puede tardar) ..."
for _ in $(seq 1 90); do
  [ "$(curl -s -o /dev/null -w '%{http_code}' http://localhost:$WEB_PORT/entrar)" = "200" ] && break
  sleep 2
done

cat <<MSG

Listo (todo local).
  App:     http://localhost:$WEB_PORT
  Studio:  http://127.0.0.1:55323
  Correo:  http://127.0.0.1:55324
  Agente:  $EMAIL / $PASSWORD
Reiniciar la base: web/scripts/local-reset.sh
MSG
