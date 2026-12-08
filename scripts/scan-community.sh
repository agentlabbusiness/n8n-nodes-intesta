#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
stage="$(mktemp -d)"
trap 'rm -rf -- "$stage"' EXIT
npm install --prefix "$stage/tool" --no-save --ignore-scripts --package-lock=false --no-audit --no-fund @n8n/scan-community-package@0.40.0
mkdir -p "$stage/source" "$stage/archive"
cp package.json "$stage/source/"
cp -a nodes "$stage/source/"
npm pack --pack-destination "$stage" --json > "$stage/pack.json"
file="$(node -pe 'JSON.parse(require("fs").readFileSync(process.argv[1]))[0].filename' "$stage/pack.json")"
tar -xzf "$stage/$file" -C "$stage/archive"
node --input-type=module - "$stage" <<'NODE'
import {pathToFileURL} from 'node:url';
const stage=process.argv[2];
const {analyzePackage}=await import(pathToFileURL(stage+'/tool/node_modules/@n8n/scan-community-package/scanner/scanner.mjs').href);
const source=await analyzePackage(stage+'/source',['nodes/**/*.ts','package.json']);
const packed=await analyzePackage(stage+'/archive/package');
console.log(JSON.stringify({scanner:'@n8n/scan-community-package@0.40.0',source,packed},null,2));
if(!source.passed||!packed.passed)process.exitCode=1;
NODE
