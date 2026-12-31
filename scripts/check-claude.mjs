import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { lstatSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { ROOT, version } from "./portable.mjs";
import { comparePackage } from "./check-codex.mjs";

const plugin = "hookie@hookie";

export function verifyClaude(rows, cache, enabled) {
  const found = rows.filter(row => row.id?.startsWith("hookie@"));
  assert.equal(found.length, enabled === null ? 0 : 1, "Unexpected Hookie installation count");
  if (enabled === null) return;
  const [entry] = found;
  assert.equal(entry.id, plugin);
  assert.equal(entry.version, version());
  assert.equal(entry.enabled, enabled);
  assert.equal(entry.scope, "user");
  assert.equal(entry.installPath, cache);
  assert.deepEqual(entry.mcpServers, { hookie: { type: "http", url: "https://app.hookie.ai/mcp" } });
}

export function compareClaude(cache) {
  assert.equal(realpathSync(cache), cache);
  let count = 0;
  for (const dir of [".claude-plugin", "commands", "hooks", "skills", "templates"])
    count += comparePackage(join(ROOT, dir), join(cache, dir));
  for (const file of [".mcp.json", "scripts/manifest.mjs"]) {
    const path = join(cache, file);
    assert.equal(realpathSync(path), path);
    assert(lstatSync(path).isFile());
    assert(readFileSync(path).equals(readFileSync(join(ROOT, file))), "Installed bytes differ for " + file);
    count++;
  }
  return count;
}

function exercise() {
  const home = realpathSync(mkdtempSync(join(tmpdir(), "hookie-claude-")));
  const config = join(home, ".claude");
  const cache = join(config, "plugins/cache/hookie/hookie", version());
  const env = {
    PATH: process.env.PATH, HOME: home, CLAUDE_CONFIG_DIR: config, CI: "true",
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1", DISABLE_TELEMETRY: "1",
    DO_NOT_TRACK: "1", DISABLE_AUTOUPDATER: "1", GIT_TERMINAL_PROMPT: "0",
  };
  const cli = (...args) => {
    const result = spawnSync("claude", ["plugin", ...args], {
      cwd: home, env, encoding: "utf8", timeout: 45000, stdio: ["ignore", "pipe", "pipe"],
    });
    assert.equal(result.status, 0, "Claude plugin " + args[0] + " failed (" + (result.error?.code ?? result.signal ?? result.status) + ")");
    return result.stdout;
  };
  const check = enabled => verifyClaude(JSON.parse(cli("list", "--json")), cache, enabled);
  try {
    check(null);
    cli("marketplace", "add", ROOT);
    cli("install", plugin, "--scope", "user");
    check(true);
    const count = compareClaude(cache);
    cli("disable", plugin, "--scope", "user");
    check(false);
    cli("enable", plugin, "--scope", "user");
    check(true);
    cli("uninstall", plugin, "--scope", "user");
    check(null);
    cli("marketplace", "remove", "hookie");
    console.log("Claude Code installed, disabled, enabled and removed Hookie " + version() + ". Verified " + count + " runtime and metadata files.");
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) exercise();
