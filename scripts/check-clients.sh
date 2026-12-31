#!/usr/bin/env bash
# Test local installs in an empty profile, without user accounts, credentials or MCP writes.
set -euo pipefail
profile=$(mktemp -d)
trap 'rm -rf -- "$profile"' EXIT
export HOME="$profile" CI=true DISABLE_TELEMETRY=1 DO_NOT_TRACK=1
export XDG_CONFIG_HOME="$HOME/.config" XDG_CACHE_HOME="$HOME/.cache"
claude plugin validate .
copilot plugin marketplace add "$PWD"
copilot plugin install hookie@hookie
copilot plugin list | tee "$HOME/copilot-list"
grep -F 'hookie@hookie' "$HOME/copilot-list"
droid plugin marketplace add "$PWD"
droid plugin install "hookie@${PWD##*/}"
droid plugin list | tee "$HOME/droid-list"
grep -F "hookie@${PWD##*/}" "$HOME/droid-list" | grep -F Enabled
# Ensure the native Droid plugin won over Claude fallback.
cmp packages/factory/mcp.json "$HOME"/.factory/plugins/cache/*/*/*/mcp.json
cmp packages/factory/README.md "$HOME"/.factory/plugins/cache/*/*/*/README.md
skills add ./packages/cursor --list | tee "$HOME/skills"
node --input-type=module - "$HOME/skills" <<'JS'
import { readFileSync } from 'node:fs';
import { stripVTControlCharacters } from 'node:util';
import { SKILLS } from './scripts/portable.mjs';
const lines = stripVTControlCharacters(readFileSync(process.argv[2], 'utf8')).split('\n').map(x => x.replace(/^[│\s]+/, '').trim());
for (const name of SKILLS) if (!lines.includes(name)) throw Error('Missing skill ' + name);
JS
# Pin the upstream validator and verify the bytes before execution.
curl -fsSL --retry 3 https://raw.githubusercontent.com/cursor/plugin-template/46216072ac5750f782f95bb325b4d12b7c3ae9c9/scripts/validate-template.mjs -o "$HOME/validate.mjs"
echo "826f55f546ce59500a6e3d7d32a15d90f3373cecc3b41486e75ae28b60647a4a  $HOME/validate.mjs" | sha256sum -c -
node "$HOME/validate.mjs"
