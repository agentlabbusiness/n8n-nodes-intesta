#!/usr/bin/env bash
set -euo pipefail
version=0.1.1
name=n8n-nodes-intesta
digest=676e0700150ebdbbd3ff04f935bc74d3ecc1446d8f6113e69b17eeeda270323d
test "$(node -p 'require("./package.json").name')" = "$name"
test "$(node -p 'require("./package.json").version')" = "$version"
test "$(node -p 'process.version')" = v24.22.3
test "$(npm --version)" = 11.19.1
npm ci --ignore-scripts --no-audit
npm test
scripts/scan-community.sh
npm pack --json > release-pack.json
printf '%s  %s\n' "$digest" "$name-$version.tgz" | sha256sum --check
