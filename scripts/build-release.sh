#!/usr/bin/env bash
set -euo pipefail
version=0.1.3
name=n8n-nodes-intesta
digest=90286f251d85db4a2737b9656bd2c0ca38e5210f3932f05318c6c416ed54cd9e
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
