import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { writeSkills } from "../scripts/portable.mjs";
import { renderBlock } from "../scripts/write-block.mjs";
import { ROOT, tmp } from "./helpers.mjs";

const pkg = tmp();
writeSkills(pkg);
const read = (...parts) => readFileSync(join(...parts), "utf8").replace(/\s+/g, " ");
const skill = name => read(pkg, "skills", name, "SKILL.md");

test("new installs verify the connected workspace and never guess another project", () => {
  const connect = skill("hookie-connect");
  assert.match(connect, /list_projects.*get_project_context.*shared: false/);
  assert.match(connect, /Connected agents → Change access/);
  const block = renderBlock(read(pkg, "skills", "hookie-setup", "templates", "managed-block.md"),
    { project_id: "target", workspace: "acme" });
  assert.match(block, /project id `target`.*workspace `acme`/);
  for (const text of [block, skill("hookie-context"), read(ROOT, "antigravity/rules/AGENTS.md")]) {
    assert.match(text, /get_code_context/);
    assert.match(text, /get_project_context/);
    assert.match(text, /read-only/i);
    assert.match(text, /mismatch/i);
  }
  for (const text of [block, skill("hookie-context")]) {
    assert.match(text, /GitHub issue/);
    assert.match(text, /thread_summary/);
  }
});

test("portable guidance distinguishes a recovered checkpoint from a new agent session", () => {
  const text = skill("hookie-delivery");
  assert.match(text, /get_code_context.*repository.*token_budget/);
  assert.match(text, /get_session_checkpoint.*session_id.*head_sha/);
  assert.match(text, /save_session_checkpoint.*expected_revision: 0/);
  assert.match(text, /409.*get_session_checkpoint/);
  assert.match(text, /board_session.*never.*handoff/i);
  assert.match(text, /claim: true.*work_item_id/);
});

test("Brain tools keep proposed lessons and feedback separate from read-only discovery", () => {
  const brain = skill("hookie-brain");
  const [readOnly, writes] = brain.split("## Write");
  for (const tool of ["get_brain_map", "get_brain_feedback", "get_brain_maintenance"]) {
    assert.ok(readOnly.includes(tool));
  }
  for (const tool of ["propose_lesson", "link_memory_to_code", "rate_brain_memory"]) {
    assert.ok(!readOnly.includes(tool));
    assert.ok(writes.includes(tool));
  }
  assert.match(writes, /checkpoint_session_id.*checkpoint_revision/);
  assert.match(writes, /private and pending/);
  assert.match(writes, /explicit.*rate_brain_memory/);
});
