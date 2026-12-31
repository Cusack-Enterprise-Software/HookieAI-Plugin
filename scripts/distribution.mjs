// Build from the committed tree so a stale local dist/ or a credential file cannot enter an archive.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, SKILLS, version } from "./portable.mjs";
import { TOOLS, MCP_URL } from "./build-packages.mjs";

const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim();
const tag = "v" + version();
const sha = git("rev-parse", "HEAD");
if (process.argv[2] && process.argv[2] !== tag) throw Error("Release tag must match " + tag);
if (git("status", "--porcelain", "--untracked-files=normal")) throw Error("Build from a clean checkout");
const parent = join(ROOT, "dist");
mkdirSync(parent, { recursive: true });
const out = mkdtempSync(join(parent, "release-"));
const repo = "Cusack-Enterprise-Software/HookieAI-Plugin";
const read = file => JSON.parse(readFileSync(join(ROOT, file), "utf8"));
const plugin = read("packages/copilot/plugin.json");
const channels = {};
for (const tool of ["claude", ...TOOLS]) {
  const file = "hookie-" + tool + "-" + version() + ".zip";
  const path = join(out, file);
  const source = tool === "claude"
    ? [sha, "--", ".claude-plugin", ".mcp.json", "skills", "commands", "hooks", "scripts/manifest.mjs",
       "scripts/write-block.mjs", "README.md", "LICENSE", "NOTICE"]
    : [sha + ":packages/" + tool];
  git("archive", "--format=zip", "--prefix=hookie/", "-o", path, ...source);
  execFileSync("unzip", ["-tq", path]);
  const entries = execFileSync("unzip", ["-Z1", path], { encoding: "utf8" }).trim().split("\n");
  if (entries.some(e => !e.startsWith("hookie/") || e.includes("../")) ||
      (tool !== "claude" && !SKILLS.every(s => entries.includes("hookie/skills/" + s + "/SKILL.md"))))
    throw Error("Unexpected package layout for " + tool);
  channels[tool] = { file, source: tool === "claude" ? "." : "packages/" + tool };
}
const pack = JSON.parse(execFileSync("npm", ["pack", "--json", "--ignore-scripts", "--pack-destination", out],
  { cwd: join(ROOT, "packages/opencode"), encoding: "utf8" }))[0];
for (const path of ["index.js", "server.js", "lib.js", ...SKILLS.map(s => "skills/" + s + "/SKILL.md")])
  if (!pack.files.some(f => f.path === path)) throw Error("npm pack omitted " + path);
channels.opencode.npm = pack.filename;
const fields = {
  "plugin-name": plugin.name, "short-description": plugin.description, "github-repository": repo,
  "plugin-path": channels.copilot.source, "immutable-ref": tag, "immutable-sha": sha, version: version(),
  license: plugin.license, "author-name": plugin.author.name, "author-url": plugin.author.url,
  "homepage-url": plugin.homepage, keywords: plugin.keywords.join(", "),
};
const copilot = "https://github.com/github/awesome-copilot/issues/new?" +
  new URLSearchParams({ template: "external-plugin.yml", title: "[External Plugin]: Hookie", ...fields });
const urls = {
  "Claude plugin and connector": "https://claude.ai/directory/manage",
  "Copilot external plugin": copilot, "Cursor": "https://cursor.com/marketplace/publish",
  "OpenCode ecosystem": "https://opencode.ai/docs/ecosystem/", "Codex": "https://platform.openai.com/plugins",
  "Google Antigravity": "https://antigravity.google/docs/build-plugins",
  "GitHub MCP discovery": "https://github.com/mcp", "Skills discovery": "https://skills.sh/" + repo.toLowerCase(),
};
writeFileSync(join(out, "distribution.json"), JSON.stringify({ repo, tag, sha, server: MCP_URL, channels, fields, urls }, null, 2) + "\n");
writeFileSync(join(out, "submission.md"), [
  "# Hookie " + tag, "", "Repository https://github.com/" + repo + "/tree/" + sha, "",
  plugin.description, "", "Hosted MCP " + MCP_URL + " (OAuth). Start read-only. Verify publisher and listing status before submission.", "",
  ...Object.entries(urls).map(([name, url]) => "- [" + name + "](" + url + ")"), "",
  ...Object.entries(fields).map(([key, value]) => "- " + key + " — " + value), "",
  "Droid users can add the repository directly. Check the registered name with droid plugin marketplace list.", "",
].join("\n"));
writeFileSync(join(out, "SHA256SUMS"), readdirSync(out).sort().map(file =>
  createHash("sha256").update(readFileSync(join(out, file))).digest("hex") + "  " + file + "\n").join(""));
console.log(out);
