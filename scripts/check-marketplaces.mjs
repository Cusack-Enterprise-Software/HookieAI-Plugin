import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { stripVTControlCharacters } from "node:util";
import { comparePackage } from "./check-codex.mjs";
import { ROOT, version } from "./portable.mjs";

const repo = "Cusack-Enterprise-Software/HookieAI-Plugin";

export function verifyCopilot(rows, enabled, live = false) {
  const found = rows.filter(row => row.name === "hookie");
  assert.equal(found.length, enabled === null ? 0 : 1, "Unexpected Copilot installation count");
  if (enabled === null) return;
  const [row] = found;
  assert.equal(row.marketplace, "hookie");
  assert.equal(row.source, live ? "live" : "installed");
  if (live) {
    assert.equal(row.installedFrom, ROOT);
    assert.equal(row.rootPath, join(ROOT, "packages/copilot"));
  }
  assert.equal(row.version, version());
  assert.equal(row.enabled, enabled);
}

export function verifyDroid(listing, id, revision) {
  const rows = stripVTControlCharacters(listing).split(/\r?\n/).map(line => line.trim().split(/\s+/))
    .filter(([name]) => name.startsWith("hookie@"));
  assert.deepEqual(rows, revision === null ? [] : [[id, "Enabled", "user", revision.slice(0, 12)]]);
}

function droidCache(factory) {
  let dir = join(factory, "cache");
  for (let depth = 0; depth < 3; depth++) {
    const entries = readdirSync(dir, { withFileTypes: true }).filter(entry => entry.isDirectory());
    assert.equal(entries.length, 1, "Expected one isolated Droid installation");
    dir = join(dir, entries[0].name);
  }
  return dir;
}

function exercise(client, remote) {
  const home = realpathSync(mkdtempSync(join(tmpdir(), "hookie-" + client + "-")));
  try {
    const env = {
      HOME: home, PATH: process.env.PATH, XDG_CONFIG_HOME: join(home, ".config"),
      XDG_CACHE_HOME: join(home, ".cache"), XDG_DATA_HOME: join(home, ".data"),
      CI: "true", DISABLE_TELEMETRY: "1", DO_NOT_TRACK: "1", NO_COLOR: "1",
      COPILOT_DISABLE_AUTO_UPDATE: "1", GIT_TERMINAL_PROMPT: "0", GIT_CONFIG_NOSYSTEM: "1",
    };
    if (remote) {
      for (const key of ["HTTPS_PROXY", "HTTP_PROXY", "NO_PROXY", "SSL_CERT_FILE", "NODE_EXTRA_CA_CERTS"])
        if (process.env[key]) env[key] = process.env[key];
    }
    function run(command, args, cwd = home) {
      const result = spawnSync(command, args, { cwd, env, encoding: "utf8", timeout: 60000, stdio: ["ignore", "pipe", "pipe"] });
      const step = command + " " + args.slice(0, 3).join(" ");
      if (result.error) throw Error(step + " failed: " + result.error.code);
      if (result.status !== 0) throw Error(step + " exited with " + (result.signal ?? result.status));
      return result.stdout.trim();
    }
    const head = cwd => run("git", ["rev-parse", "HEAD"], cwd);
    const revision = head(ROOT);
    const cli = (...args) => run(client, ["plugin", ...args]);
    const copilot = client === "copilot";
    const market = copilot ? "hookie" : basename(remote ? repo : ROOT);
    const plugin = "hookie@" + market;
    const factory = join(home, ".factory/plugins");
    cli("marketplace", "add", remote ? repo : ROOT);
    if (remote) {
      const clone = copilot ? join(env.XDG_CACHE_HOME, "copilot/marketplaces", repo.replace("/", "-"))
        : join(factory, "marketplaces", market);
      assert.equal(head(clone), revision, "The public marketplace revision differs from the checked commit");
    }
    cli("install", plugin);
    const live = copilot && !remote;
    let cache;
    let evidence = "live checkout path";
    if (!live) {
      cache = copilot ? join(home, ".copilot/installed-plugins/hookie/hookie") : droidCache(factory);
      assert.equal(realpathSync(cache), cache, "Unexpected link in the installed plugin path");
      evidence = comparePackage(join(ROOT, "packages", copilot ? "copilot" : "factory"), cache) + " files";
    }
    if (copilot) {
      const check = enabled => verifyCopilot(JSON.parse(cli("list", "--json")), enabled, live);
      check(true);
      cli("disable", plugin);
      check(false);
      cli("enable", plugin);
      check(true);
      cli("uninstall", plugin);
      check(live ? false : null);
    } else {
      verifyDroid(cli("list"), plugin, revision);
      cli("uninstall", plugin);
      verifyDroid(cli("list"), plugin, null);
    }
    if (cache) assert(!existsSync(cache), "Client left the installed package behind");
    cli("marketplace", "remove", market);
    if (live) verifyCopilot(JSON.parse(cli("list", "--json")), null);
    console.log(client + " " + (remote ? "GitHub" : "checkout") + " install and removal passed · " +
      plugin + " " + version() + " · " + evidence + " · " + revision);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  assert(args.length === 0 || (args.length === 1 && args[0] === "--github"), "Expected no arguments or --github");
  for (const client of ["copilot", "droid"]) exercise(client, args.length === 1);
}
