import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { ROOT, makeProject } from "./helpers.mjs";
import { manifest, normalizeText } from "../scripts/manifest.mjs";
import { placeBlock, renderBlock } from "../scripts/write-block.mjs";

const hex = (s) => createHash("sha256").update(s, "utf8").digest("hex");

// Hookie hashes agentic-context text normalised (hookie-ai #768); the manifest must agree.
test("manifest hashes agentic-context Markdown the way Hookie does", () => {
  const dir = makeProject();
  mkdirSync(join(dir, "agentic-context", "threads", "01-a"), { recursive: true });
  writeFileSync(join(dir, "agentic-context", "README.md"), "﻿# R\r\n\r\n");
  writeFileSync(join(dir, "agentic-context", "threads", "01-a", "summary.md"), "# A");
  writeFileSync(join(dir, "agentic-context", "notes.txt"), "not markdown");
  symlinkSync(join(dir, "agentic-context", "README.md"), join(dir, "agentic-context", "link.md"));
  const m = manifest(dir);
  assert.deepEqual(m, { files: { "README.md": hex("# R\n"), "threads/01-a/summary.md": hex("# A\n") } });
  assert.equal(normalizeText("a\r\nb\n\n"), "a\nb\n");
  const out = spawnSync(process.execPath, [join(ROOT, "scripts", "manifest.mjs"), dir], { encoding: "utf8" });
  assert.deepEqual(JSON.parse(out.stdout), m);
});

test("manifest of a repository without agentic-context is empty", () => {
  assert.deepEqual(manifest(makeProject()), { files: {} });
});

// One template for every agent tool (hookie-ai #769).
test("write-block renders the one template into AGENTS.md and CLAUDE.md, idempotently, leaving other text alone", () => {
  const dir = makeProject();
  writeFileSync(join(dir, "AGENTS.md"), "# Agents\n\nKeep this.\n");
  const run = () => spawnSync(process.execPath, [join(ROOT, "scripts", "write-block.mjs"), dir], { encoding: "utf8" });
  const first = run();
  assert.equal(first.status, 0, first.stderr);
  assert.match(first.stdout, /AGENTS\.md: updated\nCLAUDE\.md: created/);
  const agents = readFileSync(join(dir, "AGENTS.md"), "utf8");
  assert.ok(agents.startsWith("# Agents\n\nKeep this.\n\n<!-- hookie:begin -->"));
  assert.match(agents, /project id `prj_test123`/);
  for (const step of ["get_task_activity", "get_task_context", "resume", "get_project_context", "claim_work_item", "record_decision", "thread_summary", "handoff_note", "get_agentic_context", "import_agentic_context"]) assert.match(agents, new RegExp(step));
  assert.doesNotMatch(agents, /\{\{/);
  const second = run();
  assert.match(second.stdout, /AGENTS\.md: unchanged\nCLAUDE\.md: unchanged/);
  assert.equal(readFileSync(join(dir, "AGENTS.md"), "utf8"), agents);
});

test("placeBlock replaces the first block and removes a stray second one", () => {
  const b = "<!-- hookie:begin -->\nnew\n<!-- hookie:end -->";
  const twice = "# A\n\n<!-- hookie:begin -->\nold\n<!-- hookie:end -->\n\nmid\n\n<!-- hookie:begin -->\nold2\n<!-- hookie:end -->\n";
  const out = placeBlock(twice, b);
  assert.equal(out.split("<!-- hookie:begin -->").length, 2);
  assert.match(out, /new/);
  assert.match(out, /mid/);
  assert.doesNotMatch(out, /old/);
});

test("renderBlock refuses a project file without a safe id", () => {
  const t = readFileSync(join(ROOT, "templates", "managed-block.md"), "utf8");
  assert.throws(() => renderBlock(t, { project_id: "x y\n<!--" }), /project_id/);
});
