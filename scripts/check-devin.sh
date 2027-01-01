#!/usr/bin/env bash
set -euo pipefail
temp=$(mktemp -d)
trap 'rm -rf -- "$temp"' EXIT
url=https://static.devin.ai/cli/3000.18.13/devin-3000.18.13-x86_64-unknown-linux.tar.gz
digest=1edcb419fd3b1327624c2458d7d08db653a7619a6b57831076a7fe6c89f3589d
curl --proto '=https' --proto-redir '=https' -fsSL --retry 2 --max-time 150 "$url" -o "$temp/cli.tgz"
echo "$digest  $temp/cli.tgz" | sha256sum -c -
tar -xOzf "$temp/cli.tgz" bin/devin > "$temp/devin"
chmod 700 "$temp/devin"
env -i HOME="$temp/profile" PATH="$PATH" CI=1 NO_COLOR=1 DO_NOT_TRACK=1 \
  HTTP_PROXY=http://127.0.0.1:1 HTTPS_PROXY=http://127.0.0.1:1 \
  node scripts/check-devin.mjs "$temp" "$@"
