import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { checkServer } from "./check-opencode-server.mjs";
import { ROOT, SKILLS, version } from "./portable.mjs";

const name = "@hookieai/opencode";
const cliVersion = "1.19.6";
const json = file => JSON.parse(readFileSync(file, "utf8"));

export function verifyRegistration(config, expected) {
  assert.deepEqual(config.plugin, [expected], "OpenCode did not install the requested package locally");
}

export async function verifyPlugin(plugin, skills) {
  const hooks = await plugin({});
  const fresh = {};
  await hooks.config(fresh);
  assert.deepEqual(fresh.mcp, { hookie: { type: "remote", url: "https://app.hookie.ai/mcp", enabled: true } });
  assert.deepEqual(Object.keys(fresh.command).sort(), skills);
  for (const command of Object.values(fresh.command)) {
    assert.match(command.template, /\$ARGUMENTS/);
    assert.ok(command.description?.length > 0 && command.description.length <= 200);
  }
  const user = {
    mcp: { hookie: { enabled: false } },
    command: { "hookie-setup": { template: "Keep this command" } },
  };
  const saved = structuredClone(user);
  await hooks.config(user);
  assert.deepEqual(user.mcp, saved.mcp);
  assert.deepEqual(user.command["hookie-setup"], saved.command["hookie-setup"]);
}

function compareTree(expected, actual) {
  assert(lstatSync(expected).isDirectory() && lstatSync(actual).isDirectory());
  const files = readdirSync(expected).sort();
  assert.deepEqual(readdirSync(actual).sort(), files);
  for (const file of files) {
    const source = join(expected, file);
    const copy = join(actual, file);
    if (lstatSync(source).isDirectory()) compareTree(source, copy);
    else {
      assert(lstatSync(source).isFile() && lstatSync(copy).isFile());
      assert(readFileSync(source).equals(readFileSync(copy)), "Installed bytes changed for " + file);
    }
  }
}

async function check(args) {
  const server = args[0] === "--v2";
  if (server) args = args.slice(1);
  const published = args.length !== 0;
  if (published) assert(args.length === 2 && /^v\d+\.\d+\.\d+$/.test(args[0]), "Pass a release tag and artifact directory");
  const release = published ? args[0].slice(1) : version();
  const home = mkdtempSync(join(tmpdir(), "hookie-opencode-"));
  const project = join(home, "project");
  const env = {
    HOME: home, PATH: process.env.PATH, CI: "true", DO_NOT_TRACK: "1",
    XDG_CONFIG_HOME: join(home, ".config"), XDG_DATA_HOME: join(home, ".local", "share"),
    XDG_STATE_HOME: join(home, ".local", "state"), XDG_CACHE_HOME: join(home, ".cache"),
    OPENCODE_DISABLE_AUTOUPDATE: "1", OPENCODE_DISABLE_DEFAULT_PLUGINS: "1",
    OPENCODE_DISABLE_MODELS_FETCH: "1", OPENCODE_DISABLE_CLAUDE_CODE: "1",
    OPENCODE_DISABLE_EXTERNAL_SKILLS: "1", OPENCODE_DISABLE_SHARE: "1",
    npm_config_ignore_scripts: "true", npm_config_registry: "https://registry.npmjs.org",
  };
  for (const key of ["HTTPS_PROXY", "HTTP_PROXY", "NO_PROXY", "NODE_EXTRA_CA_CERTS"]) {
    if (process.env[key]) env[key] = process.env[key];
  }
  const run = (cmd, argv) => execFileSync(cmd, argv, {
    cwd: project, env, encoding: "utf8", timeout: 90000, killSignal: "SIGKILL",
  }).trim();
  try {
    mkdirSync(project);
    run("git", ["init", "-q"]);
    if (server) {
      Object.assign(env, { SHELL: "/bin/bash", LANG: "C.UTF-8", OPENCODE_DISABLE_FILEWATCHER: "1" });
      run("git", ["-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "-q", "--allow-empty", "-m", "Fixture"]);
    } else assert.equal(run("opencode", ["--version"]), cliVersion);
    const archive = published
      ? resolve(args[1], "hookieai-opencode-" + release + ".tgz")
      : join(home, run("npm", ["pack", "--silent", "--ignore-scripts", "--pack-destination", home, join(ROOT, "packages/opencode")]));
    run("tar", ["-xzf", archive]);
    const packed = join(project, "package");
    const manifest = json(join(packed, "package.json"));
    assert.equal(manifest.name, name);
    assert.equal(manifest.version, release);
    assert.equal(manifest.exports["."], "./index.js");
    const skills = readdirSync(join(packed, "skills")).sort();
    if (!published) assert.deepEqual(skills, SKILLS);
    assert(skills.includes("hookie-setup"));
    if (server) {
      assert.equal(manifest.exports["./server"], "./server.js");
      return await checkServer({ project, env, run, packed, release, published, names: skills, compareTree });
    }
    const spec = published ? name + "@" + release : pathToFileURL(packed).href;
    run("opencode", ["plugin", spec]);
    verifyRegistration(json(join(project, ".opencode", "opencode.json")), spec);
    const installed = published
      ? join(env.XDG_CACHE_HOME, "opencode/packages", spec, "node_modules", name)
      : packed;
    if (published) compareTree(packed, installed);
    await verifyPlugin((await import(pathToFileURL(join(installed, "index.js")).href)).default, skills);
    console.log("OpenCode " + cliVersion + " registered " + name + "@" + release + " (" +
      (published ? "npm, matched GitHub release" : "local npm pack") + "). Checked MCP and " + skills.length + " commands.");
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await check(process.argv.slice(2));
