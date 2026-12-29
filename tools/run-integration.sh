#!/usr/bin/env bash
# Pruebas contra el backend real, con PostgreSQL TEMPORAL (no toca tu base de desarrollo). Uso: npm run test:integration
# Requisitos: Docker, JDK 25 y el repositorio del backend al lado (o su ruta en BACKEND_DIR).
# SKIP_BUILD=1 usa el .jar ya compilado.
set -euo pipefail
cd "$(dirname "$0")/.."
BACKEND_DIR=${BACKEND_DIR:-../finanzas-backend}
PG_PORT=${PG_PORT:-55432}; API_PORT=18080
NAME=finanzas-web-pruebas-$$; TMP=$(mktemp -d); API_PID=
cleanup() { [ -z "$API_PID" ] || { kill "$API_PID" 2>/dev/null || true; wait "$API_PID" 2>/dev/null || true; }; docker rm -f -v "$NAME" >/dev/null 2>&1 || true; rm -rf "$TMP"; }
trap cleanup EXIT

if curl -s -o /dev/null "http://localhost:$API_PORT"; then echo "El puerto $API_PORT está ocupado"; exit 1; fi
[ -n "${SKIP_BUILD:-}" ] || (cd "$BACKEND_DIR" && bash gradlew bootJar --console=plain -q)
docker run -d --name "$NAME" -e POSTGRES_DB=finanzas -e POSTGRES_USER=finanzas -e POSTGRES_PASSWORD=finanzas -p "$PG_PORT:5432" postgres:17 >/dev/null
for _ in $(seq 60); do docker exec "$NAME" pg_isready -q -h 127.0.0.1 -U finanzas && break; sleep 0.5; done

# FRONTEND_URL: el origen con el que se presenta jsdom. LOCAL_ENV_FILE: no lee el .env del backend, así que no envía correos.
# RECURRING_JOB_INTERVAL: los fijos se anotan enseguida, sin esperar un minuto. ACCOUNT_DELETION_JOB_INTERVAL: igual con las
# cuentas por eliminar; la prueba adelanta su fecha en la base temporal (DB_CONTAINER)
LOCAL_ENV_FILE=ninguno MAIL_ENABLED=false RECURRING_JOB_INTERVAL=3s RECURRING_JOB_INITIAL_DELAY=1s ACCOUNT_DELETION_JOB_INTERVAL=2s DB_PORT=$PG_PORT SERVER_PORT=$API_PORT \
  FRONTEND_URL=http://localhost:3000 RATE_LIMIT_MAX_REQUESTS=1000 RATE_LIMIT_MAX_REGISTRATIONS=1000 \
  JWT_PRIVATE_KEY_LOCATION="$TMP/private.pem" JWT_PUBLIC_KEY_LOCATION="$TMP/public.pem" \
  java -jar "$BACKEND_DIR"/build/libs/finanzas-api-*.jar > "$TMP/api.log" 2>&1 &
API_PID=$!
for _ in $(seq 120); do curl -fsS "http://localhost:$API_PORT/actuator/health/readiness" >/dev/null 2>&1 && break; kill -0 "$API_PID" 2>/dev/null || break; sleep 0.5; done
curl -fsS "http://localhost:$API_PORT/actuator/health/readiness" >/dev/null || { tail -40 "$TMP/api.log"; exit 1; }

# A la vez: el cliente HTTP (Vitest) y la app en el navegador, con dos pestañas (Playwright)
FAILED=0
npx ng test --watch=false --configuration integration > "$TMP/cliente.log" 2>&1 & CLIENT=$!
API_LOG="$TMP/api.log" DB_CONTAINER="$NAME" npx playwright test --config playwright.integration.config.ts || FAILED=1
wait "$CLIENT" || FAILED=1
cat "$TMP/cliente.log"
exit $FAILED
