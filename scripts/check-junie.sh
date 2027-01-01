#!/usr/bin/env bash
set -euo pipefail
temp=$(mktemp -d)
trap 'rm -rf -- "$temp"' EXIT
url=https://github.com/JetBrains/junie/releases/download/4327.12/junie-release-4327.12-linux-amd64.zip
digest=7c6ff49a85430448232d230a1d2115e1fdacf2767afbfe2a02196adedfa3a4c1
curl --proto '=https' --proto-redir '=https' -fsSL --retry 2 --max-time 150 "$url" -o "$temp/junie.zip"
echo "$digest  $temp/junie.zip" | sha256sum -c -
unzip -q "$temp/junie.zip" -d "$temp"
env -i HOME="$temp/profile" PATH="$PATH" LANG=C.UTF-8 CI=1 DO_NOT_TRACK=1 \
  HTTP_PROXY=http://127.0.0.1:1 HTTPS_PROXY=http://127.0.0.1:1 NO_PROXY=127.0.0.1,localhost \
  JAVA_TOOL_OPTIONS="-Duser.home=$temp/profile -Dhttp.proxyHost=127.0.0.1 -Dhttp.proxyPort=1 -Dhttps.proxyHost=127.0.0.1 -Dhttps.proxyPort=1" \
  node scripts/check-junie.mjs "$temp" "$@"
