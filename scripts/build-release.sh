#!/usr/bin/env bash
set -euo pipefail
version=0.1.2
name=n8n-nodes-intesta
digest=6ef26aad8cb5a5533946081848f59af8a6d98620e08c7dc97baa935bef624d94
test "$(node -p 'require("./package.json").name')" = "$name"
test "$(node -p 'require("./package.json").version')" = "$version"
test "$(node -p 'process.version')" = v24.22.3
test "$(npm --version)" = 11.19.1
npm ci --ignore-scripts --no-audit
npm test
npm_config_ignore_scripts=true npm exec --yes --package=@n8n/scan-community-package@1.6.1 -- scan-community-package "$PWD"
npm pack --json > release-pack.json
sha256sum "$name-$version.tgz"
if [[ "${1:-}" != --measure ]]; then
printf '%s  %s\n' "$digest" "$name-$version.tgz" | sha256sum --check
fi
