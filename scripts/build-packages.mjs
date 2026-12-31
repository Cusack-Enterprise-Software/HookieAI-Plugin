#!/usr/bin/env node
// Builds the Hookie packages for agent tools other than Claude Code and Codex,
// into packages/<tool>/, which are committed so each directory can install them
// from a tag of this repository:
//
//   node scripts/build-packages.mjs           -> packages/codex, packages/copilot, packages/antigravity, packages/opencode, packages/cursor, packages/factory, packages/kiro
//   node scripts/build-packages.mjs --check   -> fails if a committed package differs from a fresh build
//
// Every package carries the portable skill set (scripts/portable.mjs) and Hookie's
// remote MCP server; none carries lifecycle scripts, whose formats differ per tool.
//   - codex:       portable Agent Plugins layout (plugin.json + mcp.json) with the OpenAI
//                  listing under extensions.com.openai, installed from this repository's
//                  Codex marketplace (.agents/plugins/marketplace.json). The public-directory
//                  ZIP is built separately by build-codex.mjs.
//   - copilot:     Agent Plugins 1.0 (root plugin.json + mcp.json), for GitHub Copilot
//                  CLI, VS Code and the awesome-copilot marketplace.
//   - antigravity: Antigravity plugin (plugin.json + mcp_config.json + an always-on rule in
//                  rules/AGENTS.md), for the Antigravity Marketplace.
//   - opencode:    an npm package for both OpenCode lines: `.` is the OpenCode 1 plugin
//                  (opencode/index.js: MCP server + one command per skill, through `config`),
//                  `./server` the OpenCode 2 plugin (opencode/server.js: MCP server + skills),
//                  which OpenCode 2 loads first. No dependencies; the plugin APIs are used
//                  for JSDoc types only.

import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

import { ROOT, version as pluginVersion, walk, writeDocs, writeSkills } from "./portable.mjs";

export const MCP_URL = "https://app.hookie.ai/mcp";
export const TOOLS = ["codex", "copilot", "antigravity", "opencode", "cursor", "factory", "kiro"];

const claude = () => JSON.parse(readFileSync(join(ROOT, ".claude-plugin", "plugin.json"), "utf8"));
const json = (v) => JSON.stringify(v, null, 2) + "\n";

/** One description for every listing: 120 to 160 characters, as Antigravity recommends. */
export const DESCRIPTION =
  "Hookie for your agents: a shared project brain (memory, decisions, documents) plus forms, webhooks and durable workflows, through one MCP server.";

export const PROMPTS = [
  "Load this project's context from Hookie before we start.",
  "Build a contact form on Hookie that posts to Slack.",
  "Why did my last webhook delivery fail?",
];

export const KEYWORDS = ["hookie", "mcp", "agent-brain", "memory", "project-context", "forms", "webhooks", "workflows", "agentic-context"];

const common = () => {
  const c = claude();
  return {
    version: c.version,
    author: { name: "Hookie", url: "https://hookie.ai" },
    homepage: "https://hookie.ai",
    repository: c.repository,
    license: c.license,
    keywords: KEYWORDS,
  };
};

export function buildCodexPackage(pkg) {
  builders.codex(pkg);
}

// Native packages keep Claude hooks out of clients with different lifecycle and consent models.
function native(pkg, tool, title) {
  const dir = join(pkg, `.${tool}-plugin`);
  mkdirSync(dir);
  const manifest = { name: "hookie", description: DESCRIPTION, ...common() };
  if (tool === "cursor") {
    manifest.displayName = "Hookie";
    manifest.logo = "assets/logo.png";
    manifest.mcpServers = "mcp.json";
    mkdirSync(join(pkg, "assets"));
    cpSync(join(ROOT, ".claude-plugin", "icon.png"), join(pkg, manifest.logo));
  }
  writeFileSync(join(dir, "plugin.json"), json(manifest));
  const hookie = tool === "cursor" ? { url: MCP_URL } : { type: "http", url: MCP_URL };
  writeFileSync(join(pkg, "mcp.json"), json({ mcpServers: { hookie } }));
  writeSkills(pkg);
  writeDocs(pkg, title);
}

function agentPlugin(pkg, title) {
  const c = common();
  writeFileSync(
    join(pkg, "plugin.json"),
    json({
      $schema: "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
      name: "hookie",
      version: c.version,
      description: DESCRIPTION,
      author: c.author,
      homepage: c.homepage,
      repository: c.repository,
      license: c.license,
      keywords: c.keywords,
    }),
  );
  writeFileSync(
    join(pkg, "mcp.json"),
    json({
      $schema: "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json",
      mcpServers: { hookie: { type: "streamable-http", url: MCP_URL } },
    }),
  );
  writeSkills(pkg);
  writeDocs(pkg, title);
}

const builders = {
  cursor(pkg) { native(pkg, "cursor", "Hookie for Cursor"); },
  factory(pkg) { native(pkg, "factory", "Hookie for Factory Droid"); },

  codex(pkg) {
    const c = common();
    const listing = JSON.parse(readFileSync(join(ROOT, "codex", "plugin.json"), "utf8").replace("{{VERSION}}", c.version));
    mkdirSync(join(pkg, "assets"));
    cpSync(join(ROOT, ".claude-plugin", "icon.png"), join(pkg, "assets", "logo.png"));
    cpSync(join(ROOT, ".claude-plugin", "icon.png"), join(pkg, "assets", "composer-icon.png"));
    writeFileSync(
      join(pkg, "plugin.json"),
      json({
        $schema: "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
        name: "hookie",
        version: c.version,
        description: DESCRIPTION,
        author: c.author,
        homepage: c.homepage,
        repository: c.repository,
        license: c.license,
        keywords: c.keywords,
        extensions: { "com.openai": { interface: listing.interface } },
      }),
    );
    const oauth = "https://good-bean-77.authkit.app/oauth2";
    // OAuth with dynamic client registration: Codex registers itself with Hookie's
    // authorization server and the user signs in with their own account. No client id,
    // no secret.
    writeFileSync(
      join(pkg, "mcp.json"),
      json({
        $schema: "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json",
        mcpServers: {
          hookie: {
            type: "streamable-http",
            url: MCP_URL,
            extensions: {
              "com.openai": {
                auth: {
                  type: "oauth",
                  client: { mode: "dcr" },
                  authorizationUrl: oauth + "/authorize",
                  tokenUrl: oauth + "/token",
                  registrationUrl: oauth + "/register",
                },
              },
            },
          },
        },
      }),
    );
    writeSkills(pkg);
    writeDocs(pkg, "Hookie for Codex");
  },

  copilot(pkg) { agentPlugin(pkg, "Hookie for GitHub Copilot"); },

  kiro(pkg) {
    agentPlugin(pkg, "Hookie for Kiro");
    const dir = join(pkg, "dev.kiro");
    mkdirSync(dir);
    cpSync(join(ROOT, "kiro", "INSTRUCTIONS.md"), join(dir, "INSTRUCTIONS.md"));
  },

  antigravity(pkg) {
    const c = common();
    mkdirSync(join(pkg, "assets"));
    cpSync(join(ROOT, ".claude-plugin", "icon.png"), join(pkg, "assets", "logo.png"));
    writeFileSync(
      join(pkg, "plugin.json"),
      json({
        $schema: "https://antigravity.google/schemas/v1/plugin.json",
        name: "hookie",
        displayName: "Hookie",
        description: DESCRIPTION,
        version: c.version,
        logo: "assets/logo.png",
        suggestedPrompts: PROMPTS,
        author: c.author,
        homepage: c.homepage,
        repository: c.repository,
        license: c.license,
        keywords: c.keywords,
      }),
    );
    // Hookie's authorization server supports dynamic client registration, so no
    // client id and no secret are needed here.
    writeFileSync(join(pkg, "mcp_config.json"), json({ mcpServers: { hookie: { url: MCP_URL } } }));
    // An always-on rule: how to use Hookie safely, and which skill covers what.
    mkdirSync(join(pkg, "rules"));
    cpSync(join(ROOT, "antigravity", "rules", "AGENTS.md"), join(pkg, "rules", "AGENTS.md"));
    writeSkills(pkg);
    writeDocs(pkg, "Hookie for Antigravity");
  },

  opencode(pkg) {
    const c = common();
    writeFileSync(
      join(pkg, "package.json"),
      json({
        name: "@hookieai/opencode",
        version: c.version,
        description: DESCRIPTION,
        type: "module",
        license: c.license,
        author: c.author,
        homepage: c.homepage,
        repository: { type: "git", url: `git+${c.repository}.git`, directory: "packages/opencode" },
        keywords: ["opencode", "opencode-plugin", ...c.keywords],
        exports: { ".": "./index.js", "./server": "./server.js" },
        files: ["index.js", "server.js", "lib.js", "skills", "README.md", "LICENSE", "NOTICE"],
        engines: { node: ">=18" },
      }),
    );
    for (const f of ["index.js", "server.js", "lib.js"]) cpSync(join(ROOT, "opencode", f), join(pkg, f));
    writeSkills(pkg);
    writeDocs(pkg, "Hookie for OpenCode");
  },
};

/** Builds every package under <out>/<tool>. */
export function build({ out = join(ROOT, "packages") } = {}) {
  const pkgs = {};
  for (const tool of TOOLS) {
    const pkg = join(out, tool);
    rmSync(pkg, { recursive: true, force: true });
    mkdirSync(pkg, { recursive: true });
    builders[tool](pkg);
    pkgs[tool] = pkg;
  }
  return { pkgs, version: pluginVersion() };
}

/** The files of a fresh build that differ from packages/, as relative paths. */
export function drift() {
  const fresh = build({ out: mkdtempSync(join(tmpdir(), "hookie-packages-")) });
  const diff = [];
  for (const tool of TOOLS) {
    const a = walk(fresh.pkgs[tool]).map((f) => relative(fresh.pkgs[tool], f));
    let b = [];
    try {
      b = walk(join(ROOT, "packages", tool)).map((f) => relative(join(ROOT, "packages", tool), f));
    } catch {}
    for (const f of new Set([...a, ...b])) {
      let same = false;
      try {
        same = readFileSync(join(fresh.pkgs[tool], f)).equals(readFileSync(join(ROOT, "packages", tool, f)));
      } catch {}
      if (!same) diff.push(`packages/${tool}/${f}`);
    }
  }
  return diff.sort();
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes("--check")) {
    const d = drift();
    if (d.length) {
      process.stderr.write(`packages/ is out of date; run npm run build:packages\n${d.map((f) => `  ${f}\n`).join("")}`);
      process.exit(1);
    }
    process.stdout.write("packages/ matches a fresh build\n");
  } else {
    const r = build();
    process.stdout.write(`Packages ${r.version}: ${Object.values(r.pkgs).map((p) => relative(ROOT, p)).join(", ")}\n`);
  }
}
