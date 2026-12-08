#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
runtime="${INTESTA_TEST_RUNTIME:-$root/runtime}"
[[ -f "$runtime/node_modules/n8n/bin/n8n" && -f "$runtime/node_modules/nock/package.json" ]]
cd "$root"
work="$(mktemp -d "$runtime/matrix-e2e.XXXXXXXX")"
mkdir -p "$work/home"
unset HTTP_PROXY HTTPS_PROXY ALL_PROXY http_proxy https_proxy all_proxy NODE_USE_ENV_PROXY
export HOME="$work/home" NODE_PATH="$runtime/node_modules" N8N_USER_FOLDER="$work" N8N_CUSTOM_EXTENSIONS="$root/dist/nodes"
export N8N_DIAGNOSTICS_ENABLED=false N8N_VERSION_NOTIFICATIONS_ENABLED=false N8N_TEMPLATES_ENABLED=false N8N_COMMUNITY_PACKAGES_ENABLED=false N8N_RUNNERS_BROKER_PORT=36880 N8N_RUNNERS_BROKER_LISTEN_ADDRESS=127.0.0.1 N8N_LOG_LEVEL=info N8N_ENFORCE_SETTINGS_FILE_PERMISSIONS=true N8N_ENCRYPTION_KEY=intesta-isolated-local-test-key-never-used-outside-tests
cli="$runtime/node_modules/n8n/bin/n8n"
node "$cli" --version
node "$root/test/matrix/build-workflows.cjs" "$work"
node "$cli" import:workflow --input="$work/custom-matrix.json" >"$work/import-custom.log" 2>&1
node "$cli" import:workflow --input="$work/builtin-matrix.json" >"$work/import-builtin.log" 2>&1
run(){
  local variant="$1" id="$2"
  local output="$work/$variant.log"
  node --require "$root/test/matrix/network-fixture.cjs" "$cli" execute --id="$id" --rawOutput >"$output" 2>&1 || { tail -100 "$output"; return 1; }
  node "$root/test/matrix/assert-execution.cjs" "$work/.n8n/database.sqlite" "$output" "$id" "$variant"
}
run custom intestaMatrixN01
run builtin intestaMatrixB01
