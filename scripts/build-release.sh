#!/usr/bin/env bash
set -euo pipefail
version=0.1.2
name=n8n-nodes-intesta
digest=b2a4f3e59876e799a778ccd9f038a2791e1af82356a7d4963f0c9819453635af
test "$(node -p 'require("./package.json").name')" = "$name"
test "$(node -p 'require("./package.json").version')" = "$version"
test "$(node -p 'process.version')" = v24.22.3
test "$(npm --version)" = 11.19.1
npm ci --ignore-scripts --no-audit
npm test
npm_config_ignore_scripts=true npm exec --yes --package=@n8n/scan-community-package@1.6.0 -- scan-community-package "$PWD"
npm pack --json > release-pack.json
printf '%s  %s\n' "$digest" "$name-$version.tgz" | sha256sum --check
