import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { MCP_URL } from "./build-packages.mjs";
import { ROOT, version } from "./portable.mjs";
import { verifyAsset } from "./release-asset.mjs";

const skill = "hookie-handoff";
const existing = { other: { type: "remote", url: "https://example.invalid/mcp", enabled: false } };

export function checkSkill(info, target, markdown) {
  const description = /^---\nname: hookie-handoff\ndescription: (.+)\n---\n/.exec(markdown)?.[1];
  assert.ok(description, "Expected the handoff skill front matter");
  assert.equal(info.name, skill);
  assert.equal(info.description, description);
  assert.equal(info.source, "openclaw-workspace");
  assert.equal(info.filePath, join(target, "SKILL.md"));
  assert.equal(info.eligible, true);
  assert.equal(info.disabled, false);
  assert.equal(info.modelVisible, true);
  assert.equal(info.userInvocable, true);
  assert.equal(info.commandVisible, true);
}

export function checkKilo(config, installed) {
  const hookie = { type: "remote", url: MCP_URL, enabled: true };
  assert.deepEqual(config.mcp, installed ? { ...existing, hookie } : existing);
}

function inProfile(client, check) {
  const home = realpathSync(mkdtempSync(join(tmpdir(), "hookie-" + client + "-")));
  try {
    const env = {
      HOME: home, PATH: process.env.PATH, NO_COLOR: "1", CI: "1",
      KILO_DISABLE_AUTOUPDATE: "1", KILO_DISABLE_MODELS_FETCH: "1", OPENCLAW_OFFLINE: "1",
    };
    const run = (command, ...args) => {
      const result = spawnSync(command, args, {
        cwd: home, env, timeout: 60000, maxBuffer: 128 * 1024, encoding: "utf8",
      });
      if (result.error) throw result.error;
      assert.equal(result.status, 0, command + " " + args[0] + " failed (" + (result.signal ?? result.status) + ")");
      return result.stdout;
    };
    check(home, (...args) => run(client, ...args), run);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}

function validate(dir, publishedTag) {
  const tag = publishedTag ?? "v" + version();
  assert.match(tag, /^v[0-9]+\.[0-9]+\.[0-9]+$/);
  const sums = readFileSync(join(dir, "SHA256SUMS"), "utf8");
  const asset = file => {
    const bytes = readFileSync(join(dir, file));
    verifyAsset(file, sums, bytes);
    return bytes;
  };
  const settings = JSON.parse(asset("kilo-mcp.json"));
  assert.deepEqual(settings, { mcp: { hookie: { type: "remote", url: MCP_URL, enabled: true } } });
  const zip = asset(skill + "-" + tag.slice(1) + ".zip");
  inProfile("kilo", (home, kilo) => {
    assert.equal(kilo("--version").trim(), "7.11.3");
    const config = join(home, ".config/kilo");
    mkdirSync(config, { recursive: true });
    const file = join(config, "kilo.jsonc");
    const inspect = () => JSON.parse(kilo("debug", "config", "--pure"));
    writeFileSync(file, JSON.stringify({ mcp: { ...existing, ...settings.mcp } }));
    checkKilo(inspect(), true);
    writeFileSync(file, JSON.stringify({ mcp: existing }));
    checkKilo(inspect(), false);
    console.log("Kilo Code " + tag + " resolved the remote MCP entry and preserved the existing disabled server through removal.");
  });
  inProfile("openclaw", (home, claw, run) => {
    assert.match(claw("--version"), /^OpenClaw 2026\.12\.25\b/);
    const archive = join(home, "handoff.zip");
    writeFileSync(archive, zip);
    const entry = skill + "/SKILL.md";
    assert.deepEqual(run("unzip", "-Z1", archive).trimEnd().split("\n"), [skill + "/", entry]);
    const markdown = run("unzip", "-p", archive, entry);
    if (!publishedTag) assert.equal(markdown, readFileSync(join(ROOT, "clients/openclaw", entry), "utf8"));
    const source = join(home, skill);
    mkdirSync(source);
    writeFileSync(join(source, "SKILL.md"), markdown);
    const installed = JSON.parse(claw("skills", "install", source, "--json"));
    const target = join(home, ".openclaw/workspace/skills", skill);
    assert.equal(installed.ok, true);
    assert.equal(installed.source, "path");
    assert.equal(installed.targetDir, target);
    checkSkill(JSON.parse(claw("skills", "info", skill, "--json")), target, markdown);
    assert.equal(readFileSync(join(target, "SKILL.md"), "utf8"), markdown);
    console.log("OpenClaw " + tag + " installed the exact skill and reported it visible and eligible. No Gateway refresh or MCP sign-in tested.");
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  assert([3, 4].includes(process.argv.length), "Expected a bundle directory and optional published tag");
  validate(process.argv[2], process.argv[3]);
}
