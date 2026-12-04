#!/usr/bin/env node
// Builds the Hookie packages for agent tools other than Claude Code and Codex,
// into packages/<tool>/, which are committed so each directory can install them
// from a tag of this repository:
//
//   node scripts/build-packages.mjs           -> packages/copilot, packages/antigravity, packages/opencode
//   node scripts/build-packages.mjs --check   -> fails if a committed package differs from a fresh build
//
// Every package carries the portable skill set (scripts/portable.mjs) and Hookie's
// remote MCP server; none carries hooks or commands, whose formats differ per tool.
//   - copilot:     Agent Plugins 1.0 (root plugin.json + mcp.json), for GitHub Copilot
//                  CLI, VS Code and the awesome-copilot marketplace.
//   - antigravity: Antigravity plugin (plugin.json + mcp_config.json), for the
//                  Antigravity Marketplace.
//   - opencode:    an npm package with an OpenCode 2 server plugin (opencode/index.js). It has no
//                  dependencies: OpenCode hands the plugin its context, and @opencode/plugin is
//                  used for JSDoc types only.

import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

import { ROOT, version as pluginVersion, walk, writeDocs, writeSkills } from "./portable.mjs";

export const MCP_URL = "https://app.hookie.ai/mcp";
export const TOOLS = ["copilot", "antigravity", "opencode"];

const claude = () => JSON.parse(readFileSync(join(ROOT, ".claude-plugin", "plugin.json"), "utf8"));
const json = (v) => JSON.stringify(v, null, 2) + "\n";

/** One description for every listing: 120 to 160 characters, as Antigravity recommends. */
export const DESCRIPTION =
  "Shared project memory for coding agents: load a Hookie project's context before work, and keep decisions and agentic-context current.";

export const PROMPTS = [
  "Link this repository to a Hookie project.",
  "Load this project's context from Hookie before we start.",
  "Sync agentic-context with Hookie before I open the PR.",
];

const common = () => {
  const c = claude();
  return {
    version: c.version,
    author: { name: "Hookie", url: "https://hookie.ai" },
    homepage: "https://hookie.ai",
    repository: c.repository,
    license: c.license,
    keywords: ["hookie", "mcp", "project-context", "memory", "agentic-context", "decisions"],
  };
};

const builders = {
  copilot(pkg) {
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
    writeDocs(pkg, "Hookie for GitHub Copilot");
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
        exports: { ".": "./index.js" },
        files: ["index.js", "skills", "README.md", "LICENSE", "NOTICE"],
        engines: { node: ">=18" },
      }),
    );
    cpSync(join(ROOT, "opencode", "index.js"), join(pkg, "index.js"));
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
