// Build from the committed tree so a stale local dist/ or a credential file cannot enter an archive.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { verifyPack } from "./verify-opencode.mjs";
import { ROOT, SKILLS, version } from "./portable.mjs";
import { TOOLS, MCP_URL } from "./build-packages.mjs";

const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim();
const tag = "v" + version();
const sha = git("rev-parse", "HEAD");
// Git treats a subtree as a bare tree and otherwise stamps it with the current time.
const mtime = git("show", "-s", "--format=%cI", sha);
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
  git("archive", "--format=zip", "--mtime=" + mtime, "--prefix=hookie/", "-o", path, ...source);
  execFileSync("unzip", ["-tq", path]);
  const entries = execFileSync("unzip", ["-Z1", path], { encoding: "utf8" }).trim().split("\n");
  if (entries.some(e => !e.startsWith("hookie/") || e.includes("../")) ||
      (tool !== "claude" && !SKILLS.every(s => entries.includes("hookie/skills/" + s + "/SKILL.md"))))
    throw Error("Unexpected package layout for " + tool);
  channels[tool] = { file, source: tool === "claude" ? "." : "packages/" + tool };
}
const clients = {};
for (const client of ["cline", "zed", "kilo", "remote"]) {
  const file = client + "-mcp.json";
  const config = read("clients/" + file);
  const remote = (config.mcpServers ?? config.mcp ?? config.context_servers).hookie;
  if (remote.url !== MCP_URL) throw Error("Unexpected endpoint for " + client);
  writeFileSync(join(out, file), JSON.stringify(config, null, 2) + "\n");
  clients[client] = file;
}
for (const client of ["junie", "windsurf", "devin"]) clients[client] = clients.remote;
delete clients.remote;
clients.continue = "continue-mcp.yaml";
writeFileSync(join(out, clients.continue), readFileSync(join(ROOT, "clients", clients.continue)));
const logo = "cline-logo.png";
const logoFile = join(out, logo);
execFileSync("convert", [join(ROOT, ".claude-plugin/icon.png"), "-resize", "400x400", "-strip",
  "-define", "png:exclude-chunk=date,time", "PNG24:" + logoFile]);
const png = readFileSync(logoFile);
if (png.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a" || png.readUInt32BE(16) !== 400 || png.readUInt32BE(20) !== 400)
  throw Error("Expected a 400×400 Cline PNG");
const skill = "hookie-handoff-" + version() + ".zip";
git("archive", "--format=zip", "--mtime=" + mtime, "--prefix=hookie-handoff/",
    "-o", join(out, skill), sha + ":clients/openclaw/hookie-handoff");
execFileSync("unzip", ["-tq", join(out, skill)]);
clients.openclaw = skill;
const directory = join(ROOT, "packages/opencode");
const report = JSON.parse(execFileSync("npm", ["pack", "--json", "--ignore-scripts", "--pack-destination", out],
  { cwd: directory, encoding: "utf8" }));
const files = git("ls-tree", "-rz", "--name-only", sha + ":packages/opencode").split("\0").filter(Boolean);
channels.opencode.npm = verifyPack(tag, report, files);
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
  "Google Antigravity": "https://forms.gle/2EX5RFYPoJe1UgxR9",
  "Kiro Power": "https://github.com/" + repo + "/tree/" + sha + "/packages/kiro",
  "Client setup": "https://github.com/" + repo + "/blob/" + sha + "/llms-install.md",
  "Cline server review": "https://github.com/cline/mcp-marketplace/issues/new?" + new URLSearchParams({
    template: "mcp-server-submission.yml", title: "[Server Submission]: Hookie",
    "repo-url": "https://github.com/" + repo,
    "additional-info": "Hosted Streamable HTTP with browser OAuth at " + MCP_URL +
      ". This public repo provides the plugin and setup instructions. The hosted service is closed source. " +
      "https://github.com/" + repo + "/blob/" + sha + "/llms-install.md",
  }),
  "GitHub MCP discovery": "https://github.com/mcp", "Skills discovery": "https://skills.sh/" + repo.toLowerCase(),
};
writeFileSync(join(out, "distribution.json"), JSON.stringify({ repo, tag, sha, server: MCP_URL, channels, clients, artwork: { cline: logo }, fields, urls }, null, 2) + "\n");
writeFileSync(join(out, "submission.md"), [
  "# Hookie " + tag, "", "Repository https://github.com/" + repo + "/tree/" + sha, "",
  plugin.description, "", "Hosted MCP " + MCP_URL + " (OAuth). Start read-only. Verify publisher and listing status before submission.", "",
  ...Object.entries(urls).map(([name, url]) => "- [" + name + "](" + url + ")"), "",
  ...Object.entries(fields).map(([key, value]) => "- " + key + " — " + value), "",
  "Test Cline in a clean profile and attach cline-logo.png (400×400) before signing the confirmations.", "",
  "Kiro users can import the unpacked Power. The OpenClaw skill requires a separate Hookie MCP connection.", "",
  "Droid users can add the repository directly. Check the registered name with droid plugin marketplace list.", "",
].join("\n"));
writeFileSync(join(out, "SHA256SUMS"), readdirSync(out).sort().map(file =>
  createHash("sha256").update(readFileSync(join(out, file))).digest("hex") + "  " + file + "\n").join(""));
console.log(out);
