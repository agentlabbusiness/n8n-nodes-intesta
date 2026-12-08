#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
runtime="${INTESTA_TEST_RUNTIME:-$root/runtime}"
[[ -f "$runtime/node_modules/n8n/bin/n8n" && -f "$runtime/node_modules/nock/package.json" ]]
cd "$root"
work="$(mktemp -d "$runtime/fixture-e2e.XXXXXXXX")"
mkdir -p "$work/home"
unset HTTP_PROXY HTTPS_PROXY ALL_PROXY http_proxy https_proxy all_proxy NODE_USE_ENV_PROXY
export HOME="$work/home" NODE_PATH="$runtime/node_modules" N8N_USER_FOLDER="$work" N8N_CUSTOM_EXTENSIONS="$root/dist/nodes"
export N8N_DIAGNOSTICS_ENABLED=false N8N_VERSION_NOTIFICATIONS_ENABLED=false N8N_TEMPLATES_ENABLED=false N8N_COMMUNITY_PACKAGES_ENABLED=false N8N_RUNNERS_BROKER_PORT=36878 N8N_RUNNERS_BROKER_LISTEN_ADDRESS=127.0.0.1 N8N_LOG_LEVEL=info N8N_ENFORCE_SETTINGS_FILE_PERMISSIONS=true N8N_ENCRYPTION_KEY=intesta-isolated-local-test-key-never-used-outside-tests
cli="$runtime/node_modules/n8n/bin/n8n"
node "$cli" --version
node - "$work" <<'NODE'
const fs=require('node:fs');
for(const [kind,id] of [['community-read','intestaSmokeRead1'],['refusal-builtin','intestaRefusal01']]){
 const wf=JSON.parse(fs.readFileSync('examples/intesta-'+kind+'.json'));wf.id=id;
 // The isolated native development loader uses the CUSTOM namespace.
 for(const node of wf.nodes) if(node.type==='n8n-nodes-intesta.intesta')node.type='CUSTOM.intesta';
 fs.writeFileSync(process.argv[2]+'/'+kind+'.json',JSON.stringify(wf));
}
NODE
node "$cli" import:workflow --input="$work/community-read.json"
node "$cli" import:workflow --input="$work/refusal-builtin.json"
run(){
  local mode="$1" id="$2"
  local output="$work/$mode.log"
  INTESTA_FIXTURE_PATH="$mode" node --require "$root/test/n8n-network-fixture.cjs" "$cli" execute --id="$id" --rawOutput >"$output" 2>&1 || { cat "$output"; return 1; }
  node "$root/test/assert-n8n-output.cjs" "$output" "$mode" "$work/.n8n/database.sqlite" "$id" || { cat "$output"; return 1; }
}
run custom intestaSmokeRead1
run builtin intestaRefusal01
