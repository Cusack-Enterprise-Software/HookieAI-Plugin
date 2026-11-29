#!/usr/bin/env node
// PreToolUse on Write, Edit, MultiEdit and NotebookEdit: when the target file
// is under agentic-context/, scan the new text for credential shapes and deny
// the write, telling Claude to replace the value with [REDACTED: what].
// The reason names the kind of credential, never the value.
// Files outside agentic-context/ are not checked. Off: HOOKIE_PLUGIN_SECRET_GUARD=0.
import { isAbsolute, relative, resolve, sep } from "node:path";
import { readInput, projectDir, emit, guard, disabled } from "./lib.mjs";

export const PATTERNS = [
  ["a private key block", /-----BEGIN [A-Z0-9 ]*PRIVATE KEY( BLOCK)?-----/],
  ["an AWS access key id", /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/],
  ["a GitHub token", /\bgh[pousr]_[A-Za-z0-9]{30,}/],
  ["a GitHub fine-grained token", /\bgithub_pat_[A-Za-z0-9_]{30,}/],
  ["a Slack token", /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
  ["a Stripe secret or restricted key", /\b(?:sk|rk)_live_[A-Za-z0-9]{10,}/],
  ["a Stripe test key", /\b(?:sk|rk)_test_[A-Za-z0-9]{10,}/],
  ["a webhook signing secret", /\bwhsec_[A-Za-z0-9]{10,}/],
  ["a Google API key", /\bAIza[0-9A-Za-z_-]{35}/],
  ["an npm token", /\bnpm_[A-Za-z0-9]{30,}/],
  ["a Docker Hub token", /\bdckr_pat_[A-Za-z0-9_-]{10,}/],
  ["a JSON Web Token", /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/],
  ["a Hookie API key", /\bhk_[A-Za-z0-9_-]{20,}/],
  ["a Hookie claim token", /\bhkc_[A-Za-z0-9_-]{16,}/],
];

// password: value / passwd = value, unless the value is already a placeholder.
const ASSIGNMENT = /\b(?:password|passwd)\b["']?\s*[:=]\s*["']?(\S{8,})/gi;
const PLACEHOLDER = /^(?:\[REDACTED|<|\$\{|\$[A-Z_]|process\.env|env\.|os\.environ|\*{3,}|x{6,}|\.\.\.|example|changeme|your[-_])/i;

/** The kinds of credential found in text, in pattern order, without duplicates. */
export function findSecrets(text) {
  if (typeof text !== "string" || !text) return [];
  const found = [];
  for (const [label, re] of PATTERNS) if (re.test(text)) found.push(label);
  for (const m of text.matchAll(ASSIGNMENT)) {
    if (!PLACEHOLDER.test(m[1])) {
      found.push("a password or secret assignment");
      break;
    }
  }
  return found;
}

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
