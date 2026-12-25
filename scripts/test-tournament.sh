#!/usr/bin/env bash
# Plays whole tournaments against a throwaway database: through the API, then through the screens.
# The database of the real app is not touched. Needs Docker and `pnpm install`.
set -euo pipefail
cd "$(dirname "$0")/.."

DB_PORT=${DB_PORT:-27999} API_PORT=${API_PORT:-3999} UI_PORT=${UI_PORT:-5199}
DB=silcher-test-mongo-$$
LOG=$(mktemp -d)
pids=()

cleanup() {
    for pid in "${pids[@]}"; do kill -- "-$pid" 2>/dev/null || true; done
    docker rm -f "$DB" >/dev/null 2>&1 || true
}
trap cleanup EXIT

# An app already listening there would be tested instead of this checkout
for port in "$DB_PORT" "$API_PORT" "$UI_PORT"; do
    if (exec 3<>"/dev/tcp/127.0.0.1/$port") 2>/dev/null; then
        echo "Port $port is in use. Set DB_PORT, API_PORT or UI_PORT to a free one." >&2
        exit 1
    fi
done

docker run -d --rm --name "$DB" -p "127.0.0.1:$DB_PORT:27017" mongo:9.0.9 >/dev/null
pnpm --filter @dart/shared build >/dev/null

echo "== Tournaments through the API"
(cd apps/backend && MONGO_URI="mongodb://127.0.0.1:$DB_PORT/dart_test" pnpm test:e2e --testTimeout=60000 --forceExit)

echo "== A tournament through the screens (logs: $LOG)"
(cd apps/backend && PORT=$API_PORT MONGO_URI="mongodb://127.0.0.1:$DB_PORT/dart_test_ui" ADMIN_PIN=1234 JUDGE_PIN=4321 \
    exec setsid pnpm start >"$LOG/backend.log" 2>&1) &
pids+=($!)
(cd apps/frontend && BACKEND_URL="http://127.0.0.1:$API_PORT" \
    exec setsid pnpm exec vite --port "$UI_PORT" --strictPort >"$LOG/frontend.log" 2>&1) &
pids+=($!)
curl -sf -o /dev/null --retry 60 --retry-delay 2 --retry-all-errors "http://localhost:$UI_PORT/api/health"
(cd apps/frontend && APP_URL="http://localhost:$UI_PORT" pnpm exec playwright test -c playwright.live.config.ts)
