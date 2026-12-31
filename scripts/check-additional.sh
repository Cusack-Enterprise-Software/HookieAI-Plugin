#!/usr/bin/env bash
set -euo pipefail
temp=$(mktemp -d)
trap 'rm -rf -- "$temp"' EXIT
npm install --prefix "$temp" --no-fund --no-audit --ignore-scripts --omit=optional \
  @kilocode/cli-linux-x64@7.11.3 openclaw@2026.12.25 @openclaw/fs-safe-linux-x64-gnu@0.29.1
PATH="$temp/node_modules/.bin:$temp/node_modules/@kilocode/cli-linux-x64/bin:$PATH" \
  node scripts/check-additional.mjs "$@"
