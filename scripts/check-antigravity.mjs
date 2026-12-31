import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { ROOT, SKILLS, version } from "./portable.mjs";

export function checkReport(report) {
  assert.equal(report.name, "hookie");
  assert.equal(report.manifest, "plugin.json");
  assert.equal(report.agentPluginsSpec, false);
  assert.deepEqual(report.findings, []);
  assert.deepEqual(report.components, {
    agents: 0, hooks: 0, mcpServers: 1, rules: 1, sidecars: 0, skills: SKILLS.length, themes: 0,
  });
}

function filename(tag) {
  assert.match(tag, /^v[0-9]+\.[0-9]+\.[0-9]+$/);
  return "hookie-antigravity-" + tag.slice(1) + ".zip";
}

export function checkArchive(tag, sums, bytes) {
  const file = filename(tag);
  const matches = sums.split(/\r?\n/).filter(line => line.endsWith("  " + file));
  assert.deepEqual(matches, [createHash("sha256").update(bytes).digest("hex") + "  " + file],
    "Expected one matching Antigravity checksum");
  return file;
}

function validate(dir, publishedTag) {
  const tag = publishedTag ?? "v" + version();
  const archive = resolve(dir, filename(tag));
  checkArchive(tag, readFileSync(join(dir, "SHA256SUMS"), "utf8"), readFileSync(archive));
  const home = mkdtempSync(join(tmpdir(), "hookie-agy-"));
  try {
    const run = args => execFileSync("agy", args, {
      cwd: home, env: { HOME: home, PATH: process.env.PATH, CI: "true" },
      timeout: 30000, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
    });
    assert.equal(run(["--version"]).trim(), "1.6.7");
    const targets = publishedTag ? [archive] : [join(ROOT, "packages/antigravity"), archive];
    for (const target of targets) {
      const report = JSON.parse(run(["plugin", "validate", target, "--strict", "--json"]));
      checkReport(report);
      console.log("Antigravity " + tag + " " + (target === archive ? "ZIP" : "directory") +
        " passed strict validation with " + report.components.skills + " skills, one rule and one MCP server.");
    }
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  assert([3, 4].includes(process.argv.length), "Expected a bundle directory and optional published tag");
  validate(process.argv[2], process.argv[3]);
}
