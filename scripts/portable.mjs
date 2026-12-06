// Shared by the package builds for agent tools other than Claude Code
// (build-codex.mjs, build-packages.mjs): the portable skill set, made neutral.
// Setup, status and sync are commands in the Claude plugin and skills here
// (codex/skills/), and the scripts and templates they run travel inside their
// skill folder, so every package works without hooks or commands.

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** Skills that live in skills/ and are used by the Claude plugin as they are (no Claude-only wording). */
export const CAPABILITY_SKILLS = ["hookie-brain", "hookie-connect", "hookie-data", "hookie-delivery", "hookie-forms", "hookie-webhooks", "hookie-workflows"];

export const SKILLS = ["agentic-context", ...CAPABILITY_SKILLS, "hookie-context", "hookie-setup", "hookie-status", "hookie-sync"].sort();

/** Claude-only wording in the shared skills, and its neutral replacement. Every rule must match. */
export const REWRITES = [
  { file: "skills/agentic-context/SKILL.md", from: "- then run `/hookie:sync`: it sends", to: "- then follow the `hookie-sync` skill: it sends" },
  { file: "skills/agentic-context/SKILL.md", from: "The plugin's secret guard refuses a write to `agentic-context/` that looks like a\n   credential.", to: "Check every file you write to `agentic-context/` for anything that looks like a\n   credential before you write it." },
  { file: "skills/agentic-context/SKILL.md", from: "In a repository linked to Hookie, `/hookie:sync` sends", to: "In a repository linked to Hookie, the `hookie-sync` skill sends" },
  { file: "skills/hookie-context/SKILL.md", from: "tell the user to run `/mcp` and sign in to Hookie with their own\n  account.", to: "ask the user to connect Hookie from this plugin's settings and sign in\n  with their own account." },
  { file: "skills/hookie-context/SKILL.md", from: "- **End of session.** The plugin hooks request automatic transcript capture when enabled. Follow an\n  explicit user request for a manual capture or the capture reminder from a hook.", to: "- **End of session.** Before you finish, record what was decided with `record_decision`, and follow the\n  `agentic-context` skill to archive the work. Capture the session with `extract_memories` only when the\n  user asks for it." },
];

/** Words that must not survive into a portable package's skills. */
export const FORBIDDEN = [/\/hookie:/, /(?<![\w.])\/mcp\b/, /CLAUDE_PLUGIN_ROOT/, /\$ARGUMENTS/, /Claude Code/, /mcp__plugin_/, /\.claude\//, /\bhooks?\b(?!ie)/i];

export function walk(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

export function version() {
  return JSON.parse(readFileSync(join(ROOT, ".claude-plugin", "plugin.json"), "utf8")).version;
}

/** Writes the portable skills into <pkg>/skills and refuses Claude-only wording. */
export function writeSkills(pkg) {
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

  // The capability skills are written neutral, so they are copied as they are.
  for (const name of CAPABILITY_SKILLS) cpSync(join(ROOT, "skills", name), join(pkg, "skills", name), { recursive: true });

  // Setup, status and sync (commands in the Claude plugin), with what they run.
  cpSync(join(ROOT, "codex", "skills"), join(pkg, "skills"), { recursive: true });
  const setup = join(pkg, "skills", "hookie-setup");
  mkdirSync(join(setup, "scripts"), { recursive: true });
  cpSync(join(ROOT, "scripts", "write-block.mjs"), join(setup, "scripts", "write-block.mjs"));
  cpSync(join(ROOT, "templates"), join(setup, "templates"), { recursive: true });
  mkdirSync(join(pkg, "skills", "hookie-sync", "scripts"), { recursive: true });
  cpSync(join(ROOT, "scripts", "manifest.mjs"), join(pkg, "skills", "hookie-sync", "scripts", "manifest.mjs"));

  for (const f of walk(join(pkg, "skills")).filter((p) => p.endsWith("SKILL.md"))) {
    const t = readFileSync(f, "utf8");
    for (const re of FORBIDDEN) if (re.test(t)) throw new Error(`${relative(pkg, f)} still says ${re}`);
  }
}

/** LICENSE and NOTICE, and the package README with its title set for the tool. */
export function writeDocs(pkg, title) {
  for (const f of ["LICENSE", "NOTICE"]) if (existsSync(join(ROOT, f))) cpSync(join(ROOT, f), join(pkg, f));
  const readme = readFileSync(join(ROOT, "codex", "README.md"), "utf8");
  if (!readme.startsWith("# Hookie for Codex\n")) throw new Error("codex/README.md title changed");
  writeFileSync(join(pkg, "README.md"), readme.replace("# Hookie for Codex\n", `# ${title}\n`));
}

