#!/usr/bin/env bash
set -euo pipefail
# Google publishes the Linux amd64 checksum in the release manifest referenced
# by https://antigravity.google/cli/install.sh. Never run the bootstrapper.
temp=$(mktemp -d)
trap 'rm -rf -- "$temp"' EXIT
url=https://storage.googleapis.com/antigravity-public/antigravity-cli/1.6.7-6098544143237120/linux-x64/cli_linux_x64.tar.gz
digest=2de21550d8eebf98b21e7c5bbb430dadece3dc66a1ae021cab3feeab2fe42b76fc5729f446f4d7158f645225034b78465dcbdbcda4b7cab20500744de58fba6b
curl --proto '=https' -fsS --max-time 120 --retry 2 "$url" -o "$temp/cli.tar.gz"
echo "$digest  $temp/cli.tar.gz" | sha512sum -c -
tar -xOzf "$temp/cli.tar.gz" antigravity > "$temp/agy"
chmod 700 "$temp/agy"
PATH="$temp:$PATH" node scripts/check-antigravity.mjs "$@"
