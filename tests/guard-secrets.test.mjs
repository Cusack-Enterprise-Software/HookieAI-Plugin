import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { runHook, makeProject, fake } from "./helpers.mjs";
import { findSecrets, inAgenticContext } from "../hooks/guard-secrets.mjs";

const dir = makeProject();

function write(path, content, tool = "Write") {
  const tool_input =
    tool === "Write"
      ? { file_path: path, content }
      : tool === "Edit"
        ? { file_path: path, old_string: "x", new_string: content }
        : tool === "MultiEdit"
          ? { file_path: path, edits: [{ old_string: "a", new_string: "fine" }, { old_string: "b", new_string: content }] }
          : { notebook_path: path, new_source: content };
  return runHook("guard-secrets.mjs", { session_id: "s1", hook_event_name: "PreToolUse", tool_name: tool, tool_input, cwd: dir }, { projectDir: dir });
}

for (const [name, make] of Object.entries(fake)) {
  test(`denies ${name} in agentic-context/`, () => {
    const r = write(join(dir, "agentic-context", "threads", "01-x", "summary.md"), `notes\n${make()}\n`);
    assert.equal(r.code, 0);
    assert.equal(r.json?.hookSpecificOutput?.permissionDecision, "deny");
    assert.match(r.json.hookSpecificOutput.permissionDecisionReason, /\[REDACTED: /);
    assert.ok(!r.stdout.includes(make()), "the reason must not repeat the secret");
  });
}

test("checks Edit, MultiEdit and NotebookEdit too, and relative paths", () => {
  for (const tool of ["Edit", "MultiEdit", "NotebookEdit"]) {
    const r = write("agentic-context/DECISIONS.md", fake.aws(), tool);
    assert.equal(r.json?.hookSpecificOutput?.permissionDecision, "deny", tool);
  }
});

test("allows a credential-shaped string outside agentic-context/", () => {
  const r = write(join(dir, "src", "config.ts"), fake.aws());
  assert.equal(r.code, 0);
  assert.equal(r.stdout, "");
});

test("allows clean text and placeholders in agentic-context/", () => {
  const r = write(join(dir, "agentic-context", "README.md"), "The key is [REDACTED: Stripe live key].\npassword: [REDACTED: db password]\n[customer] asked.");
  assert.equal(r.code, 0);
  assert.equal(r.stdout, "");
});

test("a folder merely named like agentic-context is not matched", () => {
  assert.equal(inAgenticContext(join(dir, "agentic-context-old", "x.md"), dir), false);
  assert.equal(inAgenticContext(join(dir, "agentic-context", "x.md"), dir), true);
});

test("opt-out HOOKIE_PLUGIN_SECRET_GUARD=0", () => {
  const r = runHook(
    "guard-secrets.mjs",
    { tool_name: "Write", tool_input: { file_path: join(dir, "agentic-context", "a.md"), content: fake.aws() } },
    { projectDir: dir, env: { HOOKIE_PLUGIN_SECRET_GUARD: "0" } },
  );
  assert.equal(r.stdout, "");
});

test("bad input exits 0 silently", () => {
  for (const input of ["", "not json", "[]", "{}", JSON.stringify({ tool_name: "Write", tool_input: null })]) {
    const r = runHook("guard-secrets.mjs", input, { projectDir: dir });
    assert.equal(r.code, 0);
    assert.equal(r.stdout, "");
  }
});

test("findSecrets names kinds only", () => {
  assert.deepEqual(findSecrets("nothing here"), []);
  assert.ok(findSecrets(fake.stripe()).length > 0);
});

test("blocks named private handles in archives without blocking public IDs or placeholders", () => {
  const id = randomUUID();
  for (const value of [JSON.stringify({ board_session: id }), `BOARD_SESSION=${id}`, `\`board_session\`: \`${id}\``, `--board-session ${id}`]) {
    const r = write("agentic-context/DECISIONS.md", value);
    assert.equal(r.json?.hookSpecificOutput.permissionDecision, "deny");
    assert.ok(!r.stdout.includes(id));
  }
  assert.deepEqual(findSecrets(`session_id: ${id}\nboard_session: [REDACTED: private handle]`), []);
});
