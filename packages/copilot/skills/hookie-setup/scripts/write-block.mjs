#!/usr/bin/env node
// Write the Hookie managed block into AGENTS.md and CLAUDE.md, from the one
// template in templates/managed-block.md and the repository's
// .hookie/project.json. For agent tools other than Claude Code (Codex, Cursor
// and any MCP client) that cannot run /hookie:setup.
//
//   node scripts/write-block.mjs [repository root] [--files AGENTS.md,CLAUDE.md]
//
// The block sits between <!-- hookie:begin --> and <!-- hookie:end -->.
// Running it again replaces the block; it never adds a second one and never
// changes text outside the markers. A file that does not exist is created.
// No dependencies.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const BEGIN = "<!-- hookie:begin -->";
const END = "<!-- hookie:end -->";
const SAFE = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/;
const URL_OK = /^https:\/\/[A-Za-z0-9.-]+(?::\d+)?(?:\/[\w\-./#%?=&~]*)?$/;

export function renderBlock(template, project) {
  const id = project.project_id;
  if (typeof id !== "string" || !SAFE.test(id)) throw new Error(".hookie/project.json needs a project_id");
  const slug = typeof project.project_slug === "string" && SAFE.test(project.project_slug) ? project.project_slug : id;
  const workspace = typeof project.workspace === "string" && SAFE.test(project.workspace) ? project.workspace : "unknown";
  const url = typeof project.console_url === "string" && URL_OK.test(project.console_url) ? project.console_url : `https://app.hookie.ai/#/project/${id}/overview`;
  return template
    .replaceAll("{{PROJECT_ID}}", id)
    .replaceAll("{{PROJECT_SLUG}}", slug)
    .replaceAll("{{WORKSPACE}}", workspace)
    .replaceAll("{{CONSOLE_URL}}", url)
    .trimEnd();
}

/** The file's text with exactly one managed block: the first replaced in place (any later one removed), or appended. */
export function placeBlock(existing, block) {
  if (existing === null || existing === undefined || existing.trim() === "") return `${block}\n`;
  const start = existing.indexOf(BEGIN);
  const end = start >= 0 ? existing.indexOf(END, start) : -1;
  if (end < 0) return `${existing.replace(/\n*$/, "")}\n\n${block}\n`;
  const stray = /\n*<!-- hookie:begin -->[\s\S]*?<!-- hookie:end -->\n?/g;
  return existing.slice(0, start) + block + existing.slice(end + END.length).replace(stray, "\n");
}

function main() {
  const args = process.argv.slice(2);
  const fi = args.indexOf("--files");
  const files = fi >= 0 ? String(args[fi + 1] || "").split(",").filter(Boolean) : ["AGENTS.md", "CLAUDE.md"];
  const root = resolve(args.find((a, i) => !a.startsWith("--") && (fi < 0 || i !== fi + 1)) || process.cwd());
  const project = JSON.parse(readFileSync(join(root, ".hookie", "project.json"), "utf8"));
  const template = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "templates", "managed-block.md"), "utf8");
  const block = renderBlock(template, project);
  for (const f of files) {
    if (!/^[A-Za-z0-9._-]+\.md$/.test(f)) throw new Error(`not a Markdown file at the repository root: ${f}`);
    const p = join(root, f);
    const before = existsSync(p) ? readFileSync(p, "utf8") : null;
    const after = placeBlock(before, block);
    if (after !== before) writeFileSync(p, after);
    process.stdout.write(`${f}: ${before === null ? "created" : after === before ? "unchanged" : "updated"}\n`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  try {
    main();
  } catch (e) {
    process.stderr.write(`write-block: ${e instanceof Error ? e.message : e}\n`);
    process.exit(1);
  }
}
