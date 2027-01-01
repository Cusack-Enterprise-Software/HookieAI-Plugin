#!/usr/bin/env bash
set -euo pipefail
temp=$(mktemp -d)
trap 'rm -rf -- "$temp"' EXIT
url=https://prod.download.cli.kiro.dev/stable/3.14.0/kirocli-x86_64-linux.zip
digest=71ff4460f103fc482eb5e4a44906e8355b95b3ce6594f26e62f1c93744360c40
curl --proto '=https' --proto-redir '=https' -fsSL --max-time 150 --retry 2 "$url" -o "$temp/kiro.zip"
echo "$digest  $temp/kiro.zip" | sha256sum -c -
unzip -p "$temp/kiro.zip" kirocli/bin/kiro-cli > "$temp/kiro-cli"
chmod 700 "$temp/kiro-cli"
npm install --prefix "$temp" --no-fund --no-audit --ignore-scripts @continuedev/config-yaml@1.42.0 yaml@2.9.1
env -i HOME="$temp/profile" PATH="$PATH" CI=1 NO_COLOR=1 DO_NOT_TRACK=1 KIRO_TELEMETRY_DISABLED=1 AWS_EC2_METADATA_DISABLED=true \
  node scripts/check-kiro-continue.mjs "$temp" "$@"
