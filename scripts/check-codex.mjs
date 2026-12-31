import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { ROOT, version } from "./portable.mjs";

const repository = "Cusack-Enterprise-Software/HookieAI-Plugin";
const plugin = "hookie@hookie";

function files(dir, prefix = "") {
  assert(lstatSync(dir).isDirectory(), "Expected a package directory");
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const name = prefix + entry.name;
    if (entry.isDirectory()) return files(join(dir, entry.name), name + "/");
    assert(entry.isFile(), "Unexpected link or special file in the source package");
    return [name];
  }).sort();
}

export function comparePackage(source, cache) {
  const expected = files(source);
  assert(expected.length > 0, "Empty source package");
  assert.deepEqual(files(cache), expected, "Installed file list differs from the source package");
  for (const name of expected) {
    assert(readFileSync(join(source, name)).equals(readFileSync(join(cache, name))), "Installed bytes differ for " + name);
  }
  return expected.length;
}

export function verifyListing(listing, root, remote, installed) {
  const rows = installed ? listing.installed : listing.available;
  assert.equal(rows.length, 1, "Expected exactly one Hookie plugin");
  const [item] = rows;
  assert.equal(item.pluginId, plugin);
  assert.equal(item.version, version());
  assert.equal(item.installed, installed);
  assert.equal(item.enabled, installed);
  assert.equal(item.installPolicy, "AVAILABLE");
  assert.equal(item.authPolicy, "ON_INSTALL");
  assert.deepEqual(item.source, { source: "local", path: join(root, "packages/codex") });
  assert.equal(item.marketplaceSource.sourceType, remote ? "git" : "local");
  assert.equal(item.marketplaceSource.source, remote ? "https://github.com/" + repository + ".git" : root);
}

function exercise(remote) {
  const home = realpathSync(mkdtempSync(join(tmpdir(), "hookie-codex-smoke-")));
  try {
    const codexHome = join(home, ".codex");
    mkdirSync(codexHome);
    const env = {
      PATH: process.env.PATH, HOME: home, CODEX_HOME: codexHome,
      CI: "true", NO_COLOR: "1", GIT_TERMINAL_PROMPT: "0", GIT_CONFIG_NOSYSTEM: "1",
    };
    if (remote) {
      for (const key of ["HTTPS_PROXY", "HTTP_PROXY", "NO_PROXY"]) if (process.env[key]) env[key] = process.env[key];
    }
    function run(command, args, cwd) {
      const result = spawnSync(command, args, { cwd, env, timeout: 60000, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
      const step = command + " " + args.slice(0, 3).join(" ");
      if (result.error) throw Error(step + " failed: " + result.error.code);
      if (result.status !== 0) throw Error(step + " failed with " + (result.signal ?? result.status));
      return result.stdout.trim();
    }
    const cli = (...args) => JSON.parse(run("codex", ["plugin", ...args, "--json"], home));
    const list = () => cli("list", "--marketplace", "hookie", "--available");
    const head = cwd => run("git", ["rev-parse", "HEAD"], cwd);
    const revision = head(ROOT);
    const source = remote ? [repository, "--ref", revision] : [ROOT];
    const market = cli("marketplace", "add", ...source);
    assert.equal(market.marketplaceName, "hookie");
    assert.equal(market.alreadyAdded, false);
    const root = realpathSync(market.installedRoot);
    if (remote) assert.equal(head(root), revision, "The fetched repository revision changed");
    else assert.equal(root, realpathSync(ROOT));
    verifyListing(list(), root, remote, false);
    const added = cli("add", plugin);
    assert.equal(added.pluginId, plugin);
    assert.equal(added.version, version());
    assert.equal(added.authPolicy, "ON_INSTALL");
    verifyListing(list(), root, remote, true);
    const cache = join(codexHome, "plugins/cache/hookie/hookie", version());
    assert.equal(realpathSync(added.installedPath), cache, "Expected an isolated Codex cache");
    const count = comparePackage(join(ROOT, "packages/codex"), cache);
    assert.equal(cli("remove", plugin).pluginId, plugin);
    assert(!existsSync(cache), "Codex left the installed package behind");
    const removed = list();
    assert.equal(removed.installed.length, 0);
    verifyListing(removed, root, remote, false);
    assert.equal(cli("marketplace", "remove", "hookie").marketplaceName, "hookie");
    console.log("Codex " + (remote ? "GitHub" : "checkout") + " install and removal passed · " +
      plugin + " " + version() + " · " + count + " files · " + revision);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  assert(args.length === 0 || (args.length === 1 && args[0] === "--github"), "Expected no arguments or --github");
  exercise(args.length === 1);
}
