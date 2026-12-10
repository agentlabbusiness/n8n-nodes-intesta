#!/usr/bin/env bash
set -euo pipefail
version=0.1.2
name=n8n-nodes-intesta
digest=a7bb9aaaa32502169f15afdc9d5542c49a0b5aedeabd58dd99f17e9d8893b1e4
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
