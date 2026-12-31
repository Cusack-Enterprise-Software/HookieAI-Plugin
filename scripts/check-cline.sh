#!/usr/bin/env bash
set -euo pipefail
temp=$(mktemp -d)
trap 'rm -rf -- "$temp"' EXIT
npm install --prefix "$temp" --no-fund --no-audit --ignore-scripts \
  @cline/cli-linux-x64@3.0.77 @cline/core@0.2.3
env -i HOME="$temp/profile" PATH="$temp/node_modules/.bin:$PATH" CI=1 NO_COLOR=1 DO_NOT_TRACK=1 \
  node scripts/check-cline.mjs "$temp" "$@"
