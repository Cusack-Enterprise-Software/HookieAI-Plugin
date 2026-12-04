#!/usr/bin/env node
// Builds the Codex (OpenAI) plugin package from this repository, for upload in
// the OpenAI plugin submission portal:
//
//   node scripts/build-codex.mjs            -> dist/codex/hookie/ and dist/hookie-codex-<version>.zip
//
// The Claude plugin is submitted from this repository as it is. Codex's public
// directory takes skills only (no lifecycle hooks, no commands, no userConfig,
// no MCP configuration: the remote MCP server is attached in the portal), so:
//   - the shared skills are copied with Claude-only wording made neutral;
//   - setup, status and sync, which are commands here, are skills under codex/skills/;
//   - the scripts and templates those skills run travel inside their skill folder.
// No dependencies; the ZIP is written with the system `zip`.

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** Claude-only wording in the shared skills, and its neutral replacement. Every rule must match. */
export const REWRITES = [
  { file: "skills/agentic-context/SKILL.md", from: "- then run `/hookie:sync`: it sends", to: "- then follow the `hookie-sync` skill: it sends" },
  { file: "skills/agentic-context/SKILL.md", from: "The plugin's secret guard refuses a write to `agentic-context/` that looks like a\n   credential.", to: "Check every file you write to `agentic-context/` for anything that looks like a\n   credential before you write it." },
  { file: "skills/agentic-context/SKILL.md", from: "In a repository linked to Hookie, `/hookie:sync` sends", to: "In a repository linked to Hookie, the `hookie-sync` skill sends" },
  { file: "skills/hookie-context/SKILL.md", from: "tell the user to run `/mcp` and sign in to Hookie with their own\n  account.", to: "ask the user to connect Hookie from this plugin's settings and sign in\n  with their own account." },
  { file: "skills/hookie-context/SKILL.md", from: "- **End of session.** The plugin hooks request automatic transcript capture when enabled. Follow an\n  explicit user request for a manual capture or the capture reminder from a hook.", to: "- **End of session.** Before you finish, record what was decided with `record_decision`, and follow the\n  `agentic-context` skill to archive the work. Capture the session with `extract_memories` only when the\n  user asks for it." },
];

/** Words that must not survive into the Codex package's skills. */
export const FORBIDDEN = [/\/hookie:/, /\/mcp\b/, /CLAUDE_PLUGIN_ROOT/, /\$ARGUMENTS/, /Claude Code/, /mcp__plugin_/, /\.claude\//, /\bhooks?\b(?!ie)/i];

function walk(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

export function build({ out = join(ROOT, "dist"), zip = true } = {}) {
  const version = JSON.parse(readFileSync(join(ROOT, ".claude-plugin", "plugin.json"), "utf8")).version;
  const pkg = join(out, "codex", "hookie");
  rmSync(join(out, "codex"), { recursive: true, force: true });
  mkdirSync(join(pkg, ".codex-plugin"), { recursive: true });

  // Manifest, at the version the Claude plugin carries.
  const manifest = readFileSync(join(ROOT, "codex", "plugin.json"), "utf8").replace("{{VERSION}}", version);
  JSON.parse(manifest);
  writeFileSync(join(pkg, ".codex-plugin", "plugin.json"), manifest);

  // Icons: the same square artwork as the Claude listing.
  mkdirSync(join(pkg, "assets"));
  cpSync(join(ROOT, ".claude-plugin", "icon.png"), join(pkg, "assets", "logo.png"));
  cpSync(join(ROOT, ".claude-plugin", "icon.png"), join(pkg, "assets", "composer-icon.png"));

  // Shared skills, made neutral.
  for (const name of ["agentic-context", "hookie-context"]) {
    const rel = `skills/${name}/SKILL.md`;
    let text = readFileSync(join(ROOT, rel), "utf8");
    for (const r of REWRITES.filter((x) => x.file === rel)) {
      if (!text.includes(r.from)) throw new Error(`${rel}: rewrite no longer matches: ${r.from.slice(0, 60)}…`);
      text = text.replace(r.from, r.to);
    }
    mkdirSync(join(pkg, "skills", name), { recursive: true });
    writeFileSync(join(pkg, rel), text);
  }

  // Codex-only skills (the commands of the Claude plugin), with what they run.
  cpSync(join(ROOT, "codex", "skills"), join(pkg, "skills"), { recursive: true });
  const setup = join(pkg, "skills", "hookie-setup");
  mkdirSync(join(setup, "scripts"), { recursive: true });
  cpSync(join(ROOT, "scripts", "write-block.mjs"), join(setup, "scripts", "write-block.mjs"));
  cpSync(join(ROOT, "templates"), join(setup, "templates"), { recursive: true });
  mkdirSync(join(pkg, "skills", "hookie-sync", "scripts"), { recursive: true });
  cpSync(join(ROOT, "scripts", "manifest.mjs"), join(pkg, "skills", "hookie-sync", "scripts", "manifest.mjs"));

  // README and license travel with the package.
  for (const f of ["LICENSE", "NOTICE"]) if (existsSync(join(ROOT, f))) cpSync(join(ROOT, f), join(pkg, f));
  cpSync(join(ROOT, "codex", "README.md"), join(pkg, "README.md"));

  for (const f of walk(join(pkg, "skills")).filter((p) => p.endsWith("SKILL.md"))) {
    const t = readFileSync(f, "utf8");
    for (const re of FORBIDDEN) if (re.test(t)) throw new Error(`${relative(pkg, f)} still says ${re}`);
  }

  let zipPath = null;
  if (zip) {
    zipPath = join(out, `hookie-codex-${version}.zip`);
    rmSync(zipPath, { force: true });
    // One top-level plugin folder, nothing beside it; -X drops extra file attributes.
    execFileSync("zip", ["-qrX", zipPath, "hookie"], { cwd: join(out, "codex") });
  }
  return { pkg, zip: zipPath, version };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = build();
  process.stdout.write(`Codex package ${r.version}: ${relative(ROOT, r.pkg)}${r.zip ? `, ${relative(ROOT, r.zip)}` : ""}\n`);
}
