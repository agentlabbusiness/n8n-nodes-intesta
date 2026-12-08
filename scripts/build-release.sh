#!/usr/bin/env bash
set -euo pipefail
version=0.1.0
name=n8n-nodes-intesta
digest=b09f0d29dd3f3bb14e402857e42d961079bece361c2d6548903ab19bfdf6c16b
test "$(node -p 'require("./package.json").name')" = "$name"
test "$(node -p 'require("./package.json").version')" = "$version"
test "$(node -p 'process.version')" = v24.22.3
test "$(npm --version)" = 11.19.1
npm ci --ignore-scripts --no-audit
npm test
scripts/scan-community.sh
npm pack --json > release-pack.json
printf '%s  %s\n' "$digest" "$name-$version.tgz" | sha256sum --check
