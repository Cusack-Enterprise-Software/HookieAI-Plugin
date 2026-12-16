#!/usr/bin/env node
// PreToolUse on Write, Edit, MultiEdit and NotebookEdit: when the target file
// is under agentic-context/, scan the new text for credential shapes and deny
// the write, telling Claude to replace the value with [REDACTED: what].
// The reason names the kind of credential, never the value.
// Files outside agentic-context/ are not checked. Off: HOOKIE_PLUGIN_SECRET_GUARD=0.
import { isAbsolute, relative, resolve, sep } from "node:path";
import { readInput, projectDir, emit, guard, disabled } from "./lib.mjs";

import { findSecrets } from "./credentials.mjs";
export { PATTERNS, findSecrets } from "./credentials.mjs";

/** Whether a path is inside agentic-context/ of the project (or any agentic-context/ folder). */
export function inAgenticContext(filePath, dir) {
  if (typeof filePath !== "string" || !filePath) return false;
  const abs = isAbsolute(filePath) ? filePath : resolve(dir, filePath);
  const rel = relative(dir, abs);
  if (rel && !rel.startsWith("..") && !isAbsolute(rel)) {
    return rel.split(sep)[0] === "agentic-context";
  }
  return abs.split(/[\\/]/).includes("agentic-context");
}

/** The file path and new text a tool call would write. */
export function extract(toolName, ti) {
  if (!ti || typeof ti !== "object") return { path: null, text: "" };
  switch (toolName) {
    case "Write":
      return { path: ti.file_path, text: String(ti.content ?? "") };
    case "Edit":
      return { path: ti.file_path, text: String(ti.new_string ?? "") };
    case "MultiEdit":
      return {
        path: ti.file_path,
        text: Array.isArray(ti.edits) ? ti.edits.map((e) => String((e && e.new_string) ?? "")).join("\n") : "",
      };
    case "NotebookEdit":
      return { path: ti.notebook_path, text: String(ti.new_source ?? "") };
    default:
      return { path: ti.file_path ?? null, text: String(ti.content ?? ti.new_string ?? "") };
  }
}

function main() {
  guard(() => {
    if (disabled("HOOKIE_PLUGIN_SECRET_GUARD")) return;
    const input = readInput();
    const { path, text } = extract(input.tool_name, input.tool_input);
    if (!inAgenticContext(path, projectDir(input))) return;
    const found = findSecrets(text);
    if (!found.length) return;
    emit({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason:
          `Hookie: this write to agentic-context/ looks like it contains ${found.join(", ")}. ` +
          `agentic-context/ is committed and shared, so it must never hold a credential. ` +
          `Replace each value with [REDACTED: what it is], for example [REDACTED: Stripe live key], ` +
          `and customer email addresses with [customer], then write the file again.`,
      },
    });
  });
}

// Run as a hook; importing the module (the tests do) only loads the helpers.
if (process.argv[1] && /guard-secrets\.mjs$/.test(process.argv[1])) main();
