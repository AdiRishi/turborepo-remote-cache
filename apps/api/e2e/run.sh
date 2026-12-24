#!/usr/bin/env bash
# Starts the built Worker under `wrangler dev`, runs the contract tests, checks that it serves the
# dashboard, runs the real `turbo` CLI against it, and stops it again. Two more Workers have accounts turned
# on, with a company's sign-in and with personal sign-in. Run it through `pnpm test:e2e` at the root, which builds first.
set -eu

cd "$(dirname "$0")/.."
base_url=http://localhost:8787
accounts_url=http://localhost:8788
personal_url=http://localhost:8790
setup_code=e2e-setup-code-of-the-owner
provider_port=8789

# Another server on the port would answer instead of this build.
for url in "$base_url" "$accounts_url" "$personal_url" "http://localhost:$provider_port"; do
  if curl --silent --output /dev/null "$url"; then
    echo "Something is already listening on $url. Stop it and run again."
    exit 1
  fi
done

log="$(mktemp)"
accounts_log="$(mktemp)"
accounts_state="$(mktemp -d)"
personal_log="$(mktemp)"
personal_state="$(mktemp -d)"

workers=()

stop() {
  status=$?
  for worker in "${workers[@]}"; do
    kill -TERM -- "-$worker" 2> /dev/null || true
  done
  if [ "$status" -ne 0 ]; then
    cat "$log" "$accounts_log" "$personal_log"
  fi
  rm -rf "$log" "$accounts_log" "$accounts_state" "$personal_log" "$personal_state"
}
trap stop EXIT

wait_for() {
  attempts=0
  until curl --silent --fail "$1/ping" > /dev/null; do
    attempts=$((attempts + 1))
    if [ "$attempts" -ge 60 ]; then
      echo "The Worker at $1 did not start within 60 seconds"
      exit 1
    fi
    sleep 1
  done
}

# Job control gives each Worker its own process group, so stopping it also stops workerd. The script runs
# under bash because dash turns job control off without a terminal and cannot signal a process group.
set -m
pnpm preview > "$log" 2>&1 &
workers+=($!)
set +m
# Workers that start at once can pick the same internal port.
wait_for "$base_url"
set -m
pnpm exec wrangler dev --port 8788 --inspector-port 9230 --persist-to "$accounts_state" \
  --var TURBO_TOKEN:test-token \
  --var "OIDC_ISSUER:http://127.0.0.1:$provider_port" \
  --var OIDC_CLIENT_ID:cache \
  --var OIDC_CLIENT_SECRET:client-secret \
  --var AUTH_SECRET:e2e-auth-secret-of-at-least-32-bytes \
  --var "SERVER_URL:$accounts_url" \
  --var ADMIN_EMAILS:root@acme.com \
  --var ALLOWED_EMAIL_DOMAINS:acme.com > "$accounts_log" 2>&1 &
workers+=($!)
set +m
wait_for "$accounts_url"
set -m
pnpm exec wrangler dev --port 8790 --inspector-port 9231 --persist-to "$personal_state" \
  --var TURBO_TOKEN:test-token \
  --var PERSONAL_SIGN_IN:passkey \
  --var "SETUP_CODE:$setup_code" \
  --var AUTH_SECRET:e2e-auth-secret-of-at-least-32-bytes \
  --var "SERVER_URL:$personal_url" > "$personal_log" 2>&1 &
workers+=($!)
set +m
wait_for "$personal_url"

CONTRACT_BASE_URL="$base_url" pnpm exec vitest run tests/contract
curl --silent --fail "$base_url/" | grep --quiet '<title>Turborepo Remote Cache</title>'
echo 'the Worker serves the dashboard at the root'
E2E_BASE_URL="$base_url" E2E_ACCOUNTS_URL="$accounts_url" E2E_PROVIDER_PORT="$provider_port" \
  E2E_PERSONAL_URL="$personal_url" E2E_SETUP_CODE="$setup_code" \
  pnpm exec vitest run --config e2e/vitest.config.ts
