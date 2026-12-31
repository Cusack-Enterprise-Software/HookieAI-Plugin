import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { build, FORBIDDEN } from "../scripts/build-codex.mjs";
import { SKILLS } from "../scripts/portable.mjs";

// The Codex package is checked against the OpenAI plugin submission limits
// (developers.openai.com/plugins/deploy/submission and submission-errors).

const out = mkdtempSync(join(tmpdir(), "hookie-codex-"));
const { pkg, zip, version } = build({ out });
const manifest = JSON.parse(readFileSync(join(pkg, "plugin.json"), "utf8"));
const claude = JSON.parse(readFileSync(new URL("../.claude-plugin/plugin.json", import.meta.url), "utf8"));
const walk = (d) => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));

test("manifest carries the Claude plugin's version and the required fields", () => {
  assert.equal(manifest.version, claude.version);
  assert.equal(version, claude.version);
  assert.match(manifest.name, /^[a-z0-9][a-z0-9-]{0,62}[a-z0-9]$/);
  assert.ok(manifest.description.length > 0);
  assert.ok(manifest.author.name.length > 0 && manifest.author.name.length <= 120);
  assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
});

test("listing fields are within the final-submission limits", () => {
  const i = manifest.extensions["com.openai"].interface;
  assert.ok(i.displayName.length > 0 && i.displayName.length <= 30, "displayName <= 30");
  assert.ok(i.shortDescription.length > 0 && i.shortDescription.length <= 30 && !i.shortDescription.includes("\n"), "shortDescription <= 30, one line");
  assert.ok(i.longDescription.length > 0 && i.longDescription.length <= 4000);
  assert.ok(i.developerName.length > 0 && i.developerName.length <= 80);
  assert.ok(manifest.keywords.length <= 25);
  assert.ok(i.defaultPrompt.length <= 3 && i.defaultPrompt.every((p) => p.length <= 128));
  assert.ok(i.capabilities.length <= 20);
  assert.ok(["Productivity", "Creativity", "Developer Tools", "Business & Operations", "Data & Analytics", "Communication", "Education & Research", "Security", "Finance", "Healthcare", "Travel", "Entertainment", "Other"].includes(i.category));
  for (const k of ["websiteURL", "supportURL", "privacyPolicyURL", "termsOfServiceURL"]) assert.match(i[k], /^https:\/\/[^@\s]+$/, k);
  for (const k of ["brandColor", "brandColorDark"]) assert.match(i[k], /^#[0-9A-Fa-f]{6}$/);
});

function contrast(a, b) {
  const lum = (hex) => {
    const c = [1, 3, 5].map((o) => parseInt(hex.slice(o, o + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

test("brand colours have the contrast the directory asks for", () => {
  assert.ok(contrast(manifest.extensions["com.openai"].interface.brandColor, "#FFFFFF") >= 2);
  assert.ok(contrast(manifest.extensions["com.openai"].interface.brandColorDark, "#212121") >= 2);
});

test("logo and composer icon are square PNGs within the size limits", () => {
  for (const k of ["logo", "composerIcon"]) {
    const rel = manifest.extensions["com.openai"].interface[k];
    assert.match(rel, /^\.\/assets\//);
    const buf = readFileSync(join(pkg, rel));
    assert.equal(buf.subarray(1, 4).toString(), "PNG");
    const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
    assert.equal(w, h);
    assert.ok(w >= 48 && w <= 4096);
    assert.ok(buf.length <= 5 * 1024 * 1024);
  }
});

test("portable package: no hooks, commands, legacy MCP or app configuration, Claude settings or userConfig", () => {
  const files = walk(pkg).map((f) => f.slice(pkg.length + 1));
  for (const f of files) assert.doesNotMatch(f, /^(hooks|commands)\/|^\.mcp\.json$|^\.app\.json$|^\.claude|CLAUDE\.md$/, f);
  assert.ok(!("hooks" in manifest) && !("apps" in manifest) && !("mcpServers" in manifest) && !("userConfig" in manifest));
  assert.ok(!JSON.stringify(manifest).includes("user_config"));
});

test("every skill has a matching name and a description, and no Claude-only wording", () => {
  const skills = readdirSync(join(pkg, "skills"));
  assert.deepEqual(skills.sort(), SKILLS);
  for (const s of skills) {
    const t = readFileSync(join(pkg, "skills", s, "SKILL.md"), "utf8");
    const fm = /^---\n([\s\S]*?)\n---\n/.exec(t)?.[1] ?? "";
    assert.match(fm, new RegExp(`^name: ${s}$`, "m"));
    assert.match(fm, /^description: \S/m);
    for (const re of FORBIDDEN) assert.doesNotMatch(t, re, `${s}: ${re}`);
  }
});

test("the scripts a skill runs are inside that skill", () => {
  assert.ok(statSync(join(pkg, "skills", "hookie-sync", "scripts", "manifest.mjs")).isFile());
  assert.ok(statSync(join(pkg, "skills", "hookie-setup", "scripts", "write-block.mjs")).isFile());
  assert.ok(statSync(join(pkg, "skills", "hookie-setup", "templates", "managed-block.md")).isFile());
});

test("the bundled write-block script finds its template from inside the skill", () => {
  const repo = mkdtempSync(join(tmpdir(), "hookie-repo-"));
  execFileSync("mkdir", ["-p", join(repo, ".hookie")]);
  execFileSync("node", ["-e", `require('fs').writeFileSync(${JSON.stringify(join(repo, ".hookie", "project.json"))}, JSON.stringify({project_id:"p1",project_slug:"s",workspace:"w",console_url:"https://app.hookie.ai/#/project/p1/overview"}))`]);
  execFileSync("node", [join(pkg, "skills", "hookie-setup", "scripts", "write-block.mjs"), repo]);
  assert.match(readFileSync(join(repo, "AGENTS.md"), "utf8"), /<!-- hookie:begin -->[\s\S]*p1[\s\S]*<!-- hookie:end -->/);
});

test("the ZIP holds exactly one plugin root and no secrets", () => {
  const list = execFileSync("unzip", ["-Z1", zip], { encoding: "utf8" }).trim().split("\n");
  assert.ok(list.every((n) => n === "hookie/" || n.startsWith("hookie/")), "one top-level folder");
  assert.ok(list.includes("hookie/plugin.json"));
  assert.equal(execFileSync("unzip", ["-p", zip, "hookie/mcp.json"], { encoding: "utf8" }),
    readFileSync(new URL("../packages/codex/mcp.json", import.meta.url), "utf8"));
  for (const f of walk(pkg).filter((p) => /\.(md|json|mjs|yml)$/.test(p))) {
    assert.doesNotMatch(readFileSync(f, "utf8"), /(ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{40,}|sk-[A-Za-z0-9]{32,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----\n[A-Za-z0-9+/]{40})/, f);
  }
});
