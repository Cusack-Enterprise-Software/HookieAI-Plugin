import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { runHook, makeProject, tmp } from "./helpers.mjs";

function codeChange(dir) {
  mkdirSync(join(dir, "src"), { recursive: true });
  writeFileSync(join(dir, "src", "app.js"), "export const x = 1;\n");
}
function archiveChange(dir) {
  mkdirSync(join(dir, "agentic-context"), { recursive: true });
  writeFileSync(join(dir, "agentic-context", "README.md"), "# agentic-context\n");
}

test("code changed without agentic-context: blocks once per session", () => {
  const dir = makeProject({ git: true });
  codeChange(dir);
  const state = tmp();
  const input = { session_id: "abc", stop_hook_active: false, transcript_path: "/tmp/t.jsonl" };
  const first = runHook("stop.mjs", input, { projectDir: dir, stateDir: state });
  assert.equal(first.code, 0);
  assert.equal(first.json?.decision, "block");
  assert.match(first.json.reason, /agentic-context/);
  assert.match(first.json.reason, /extract_memories/);
  assert.match(first.json.reason, /DECISIONS\.md/);

  const second = runHook("stop.mjs", input, { projectDir: dir, stateDir: state });
  assert.equal(second.code, 0);
  assert.equal(second.stdout, "");

  const otherSession = runHook("stop.mjs", { ...input, session_id: "def" }, { projectDir: dir, stateDir: state });
  assert.equal(otherSession.json?.decision, "block");
});

test("stop_hook_active true: never blocks", () => {
  const dir = makeProject({ git: true });
  codeChange(dir);
  const r = runHook("stop.mjs", { session_id: "a1", stop_hook_active: true }, { projectDir: dir });
  assert.equal(r.code, 0);
  assert.equal(r.stdout, "");
});

test("opt-out HOOKIE_PLUGIN_STOP_CHECK=0", () => {
  const dir = makeProject({ git: true });
  codeChange(dir);
  const r = runHook("stop.mjs", { session_id: "a2" }, { projectDir: dir, env: { HOOKIE_PLUGIN_STOP_CHECK: "0" } });
  assert.equal(r.stdout, "");
});

test("code and agentic-context both changed: no block", () => {
  const dir = makeProject({ git: true });
  codeChange(dir);
  archiveChange(dir);
  const r = runHook("stop.mjs", { session_id: "a3" }, { projectDir: dir });
  assert.equal(r.stdout, "");
});

test("only .hookie/ changed: no block", () => {
  const dir = makeProject({ git: true });
  const r = runHook("stop.mjs", { session_id: "a4" }, { projectDir: dir });
  assert.equal(r.stdout, "");
});

test("unlinked repo: no block", () => {
  const dir = makeProject({ linked: false, git: true });
  codeChange(dir);
  const r = runHook("stop.mjs", { session_id: "a5" }, { projectDir: dir });
  assert.equal(r.stdout, "");
});

test("not a git repository: no block and no error", () => {
  const dir = makeProject({ git: false });
  codeChange(dir);
  const r = runHook("stop.mjs", { session_id: "a6" }, { projectDir: dir });
  assert.equal(r.code, 0);
  assert.equal(r.stdout, "");
});

test("bad input exits 0 silently", () => {
  const dir = makeProject({ git: true });
  for (const input of ["", "nope", "{}"]) {
    const r = runHook("stop.mjs", input, { projectDir: dir });
    assert.equal(r.code, 0);
    assert.equal(r.stdout, "");
  }
});

test("PreCompact leaves a marker and adds summary instructions; Stop then asks for extract_memories once", () => {
  const dir = makeProject({ git: true });
  const state = tmp();
  const pc = runHook("pre-compact.mjs", { session_id: "c1", trigger: "auto", custom_instructions: null }, { projectDir: dir, stateDir: state });
  assert.equal(pc.code, 0);
  assert.match(pc.stdout, /decisions/);
  assert.match(pc.stdout, /session handles/);
  assert.ok(existsSync(join(state, "c1.pending-capture")));

  const stop = runHook("stop.mjs", { session_id: "c1", stop_hook_active: false }, { projectDir: dir, stateDir: state });
  assert.equal(stop.json?.decision, "block");
  assert.match(stop.json.reason, /extract_memories/);
  assert.doesNotMatch(stop.json.reason, /summary\.md/);
  assert.equal(existsSync(join(state, "c1.pending-capture")), false);

  const again = runHook("stop.mjs", { session_id: "c1" }, { projectDir: dir, stateDir: state });
  assert.equal(again.stdout, "");
});

test("PreCompact in an unlinked repo, or opted out, does nothing", () => {
  const state = tmp();
  const un = makeProject({ linked: false });
  const r1 = runHook("pre-compact.mjs", { session_id: "c2", trigger: "manual" }, { projectDir: un, stateDir: state });
  assert.equal(r1.stdout, "");
  assert.equal(existsSync(join(state, "c2.pending-capture")), false);

  const dir = makeProject();
  const r2 = runHook("pre-compact.mjs", { session_id: "c3", trigger: "manual" }, { projectDir: dir, stateDir: state, env: { HOOKIE_PLUGIN_CAPTURE: "0" } });
  assert.equal(r2.stdout, "");
  assert.equal(existsSync(join(state, "c3.pending-capture")), false);
});

test("linked repo with no code change and no pending capture: no block", () => {
  const dir = makeProject({ git: true });
  archiveChange(dir);
  const r = runHook("stop.mjs", { session_id: "c4" }, { projectDir: dir });
  assert.equal(r.stdout, "");
});

test("capture opt-out honors a pending marker and keeps the local archive reminder", () => {
  const dir = makeProject({ git: true });
  const stateDir = tmp();
  const input = { session_id: "opt-out", transcript_path: "/tmp/transcript.jsonl" };
  const opts = { projectDir: dir, stateDir };
  runHook("pre-compact.mjs", input, opts);
  const disabled = { ...opts, env: { HOOKIE_PLUGIN_CAPTURE: "0" } };
  const resumed = runHook("session-start.mjs", { ...input, source: "compact" }, disabled);
  assert.match(resumed.json.hookSpecificOutput.additionalContext, /get_project_context/);
  assert.doesNotMatch(resumed.stdout, /extract_memories|transcript.jsonl/);
  assert.equal(runHook("stop.mjs", input, disabled).stdout, "");
  codeChange(dir);
  const stop = runHook("stop.mjs", input, disabled);
  assert.match(stop.json.reason, /agentic-context/);
  assert.doesNotMatch(stop.stdout, /extract_memories|transcript.jsonl/);
});

test("a compaction capture cannot move with a session to another project", () => {
  const dir = makeProject({ git: true });
  const opts = { projectDir: dir, stateDir: tmp() };
  const input = { session_id: "relinked" };
  runHook("pre-compact.mjs", input, opts);
  writeFileSync(join(dir, ".hookie", "project.json"), JSON.stringify({ project_id: "new_project" }));
  const resumed = runHook("session-start.mjs", { ...input, source: "compact" }, opts);
  assert.match(resumed.json.hookSpecificOutput.additionalContext, /new_project/);
  assert.doesNotMatch(resumed.stdout, /extract_memories/);
  codeChange(dir);
  const stop = runHook("stop.mjs", input, opts);
  assert.match(stop.json.reason, /agentic-context/);
  assert.doesNotMatch(stop.stdout, /extract_memories/);
});

// Hookie #767: on a working branch, the session ends with a hand-off note.
import { execFileSync } from "node:child_process";
test("on a working branch: asks for end_session with a hand-off note, also when agentic-context changed", () => {
  const dir = makeProject({ git: true });
  execFileSync("git", ["-C", dir, "checkout", "-q", "-b", "issue-767-claims"]);
  codeChange(dir);
  const first = runHook("stop.mjs", { session_id: "h1" }, { projectDir: dir, stateDir: tmp() });
  assert.match(first.json.reason, /end_session/);
  assert.doesNotMatch(first.json.reason, /start_session/);
  assert.match(first.json.reason, /handoff_note/);
  assert.match(first.json.reason, /verified matching task with write access/);
  assert.match(first.json.reason, /commit or uncommitted state.*tests and any failures/);
  assert.match(first.json.reason, /branch "issue-767-claims"/);
  archiveChange(dir);
  const second = runHook("stop.mjs", { session_id: "h2" }, { projectDir: dir, stateDir: tmp() });
  assert.equal(second.json?.decision, "block");
  assert.match(second.json.reason, /hand-off note/);
  assert.doesNotMatch(second.json.reason, /DECISIONS\.md/);
  for (const setting of ["HOOKIE_PLUGIN_SESSIONS", "HOOKIE_PLUGIN_TASK_CONTEXT"]) {
    const off = runHook("stop.mjs", { session_id: "h3" }, { projectDir: dir, stateDir: tmp(), env: { [setting]: "0" } });
    assert.equal(off.stdout, "", setting);
  }
});

test("compaction and stop remind the agent to send only authorized summaries without transcript paths", () => {
  const dir = makeProject({ git: true });
  const input = { session_id: "private", transcript_path: "/private/transcript.jsonl" };
  const opts = { projectDir: dir, stateDir: tmp() };
  runHook("pre-compact.mjs", input, opts);
  const resumed = runHook("session-start.mjs", { ...input, source: "compact" }, opts);
  codeChange(dir);
  const stopped = runHook("stop.mjs", input, opts);
  for (const reminder of [resumed.json.hookSpecificOutput.additionalContext, stopped.json.reason]) {
    assert.ok(!reminder.includes(input.transcript_path));
    assert.match(reminder, /authorized.*extract_memories/);
    assert.match(reminder, /session handles.*raw logs/);
  }
});

test("on main: no hand-off ask", () => {
  const dir = makeProject({ git: true });
  codeChange(dir);
  const r = runHook("stop.mjs", { session_id: "h4" }, { projectDir: dir, stateDir: tmp() });
  assert.doesNotMatch(r.json.reason, /end_session/);
});
