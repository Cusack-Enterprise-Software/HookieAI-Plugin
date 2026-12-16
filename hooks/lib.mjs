// Shared helpers for the Hookie plugin's hooks. No dependencies.
//
// Every hook is defensive: a hook that cannot read its input, finds something
// unexpected or throws exits 0 with no output, so a broken hook never blocks
// the person using Claude.
import { execFileSync } from "node:child_process";
import { readFileSync, existsSync, lstatSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { findSecrets } from "./credentials.mjs";

/** Read all of stdin and parse it as JSON. Returns {} when there is nothing usable. */
export function readInput() {
  try {
    const raw = readFileSync(0, "utf8");
    if (!raw.trim()) return {};
    const v = JSON.parse(raw);
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

/** The project directory: CLAUDE_PROJECT_DIR, then the hook input's cwd, then process.cwd(). */
export function projectDir(input = {}) {
  const d = process.env.CLAUDE_PROJECT_DIR || (typeof input.cwd === "string" && input.cwd) || process.cwd();
  return resolve(d);
}

const SAFE = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/;
const safeLabel = (value) => typeof value === "string" && SAFE.test(value) && !findSecrets(value).length;

/**
 * Read .hookie/project.json. Returns null when it is missing or malformed.
 * Values are checked against a narrow character set because they are placed
 * in Claude's context: a hand-edited file must not be able to inject text.
 */
export function readProject(dir) {
  try {
    const p = join(dir, ".hookie", "project.json");
    if (!existsSync(p)) return null;
    const j = JSON.parse(readFileSync(p, "utf8"));
    if (!j || typeof j !== "object") return null;
    const id = safeLabel(j.project_id) ? j.project_id : null;
    if (!id) return null;
    const slug = safeLabel(j.project_slug) ? j.project_slug : id;
    const workspace = safeLabel(j.workspace) ? j.workspace : null;
    const url =
      typeof j.console_url === "string" && /^https:\/\/[A-Za-z0-9.-]+(?::\d+)?(?:\/[\w\-./#%?=&~]*)?$/.test(j.console_url)
        ? j.console_url
        : null;
    return { project_id: id, project_slug: slug, workspace, console_url: url };
  } catch {
    return null;
  }
}

/** A session id made safe for a file name, or null. */
export function safeSessionId(input = {}) {
  const s = input.session_id;
  if (typeof s !== "string" || !s) return null;
  return /^[A-Za-z0-9_-]{1,128}$/.test(s) ? s : null;
}

/** Where the plugin keeps per-session markers: outside the repository, in the OS temp dir. */
export function stateDir() {
  const uid = process.getuid?.();
  const d = process.env.HOOKIE_PLUGIN_STATE_DIR || join(tmpdir(), uid === undefined ? "hookie-plugin" : `hookie-plugin-${uid}`);
  mkdirSync(d, { recursive: true, mode: 0o700 });
  const st = lstatSync(d);
  if (!st.isDirectory() || (uid !== undefined && (st.uid !== uid || (st.mode & 0o077) !== 0))) {
    throw new Error("Session state requires a private directory");
  }
  return d;
}

export function markerPath(sessionId, kind) {
  return join(stateDir(), `${sessionId}.${kind}`);
}

export function hasMarker(sessionId, kind) {
  try {
    return existsSync(markerPath(sessionId, kind));
  } catch {
    return false;
  }
}

/** A compaction reminder belongs to the project that requested the capture. */
export function hasPendingCapture(sessionId, project) {
  try {
    const marker = JSON.parse(readFileSync(markerPath(sessionId, "pending-capture"), "utf8"));
    return marker.project_id === project.project_id;
  } catch {
    return false;
  }
}

export function setMarker(sessionId, kind, body = "") {
  try {
    writeFileSync(markerPath(sessionId, kind), body || new Date().toISOString(), {
      mode: 0o600, flag: kind === "stop-asked" ? "wx" : "w",
    });
    return true;
  } catch {
    return false;
  }
}

export function clearMarker(sessionId, kind) {
  try {
    rmSync(markerPath(sessionId, kind), { force: true });
  } catch {
    /* ignore */
  }
}

/** Print one JSON object and exit 0. */
export function emit(obj) {
  process.stdout.write(JSON.stringify(obj));
  process.exit(0);
}

/** Run a hook body; any thrown error ends the hook silently with exit 0. */
export function guard(fn) {
  try {
    fn();
  } catch {
    /* a broken hook must never block the user */
  }
  process.exit(0);
}

/** An env var set to 0, false, off or no turns a hook off. */
export function disabled(name) {
  const v = (process.env[name] || "").trim().toLowerCase();
  return v === "0" || v === "false" || v === "off" || v === "no";
}

/** Text Claude is told about a pending memory capture. */
export function captureInstruction(project) {
  return (
    `Only if capture is authorized for this verified project, call extract_memories with project_id ${JSON.stringify(project.project_id)}, client "claude-code" ` +
    `and transcript set to a short summary of approved decisions and facts from this session. ` +
    `Exclude credentials, session handles, raw logs, tool output, private text and data from other workspaces. ` +
    `Report whether Hookie saved these or queued them for review. ` +
    `If the Hookie tools are not connected or the call fails, say so in one line and carry on.`
  );
}

/** Branches that are not one task's work. */
export const TRUNKS = new Set(["main", "master", "trunk", "develop", "development"]);

// Read only local Git metadata. A remote URL can contain credentials or
// arbitrary input. Never forward it, expand aliases or contact the remote.
function gitLine(dir, ...args) {
  try {
    const value = execFileSync("git", ["-C", dir, ...args], {
      encoding: "utf8", timeout: 2000, maxBuffer: 8192, stdio: ["ignore", "pipe", "ignore"],
    }).replace(/\n$/, "");
    return /[\r\n]/.test(value) || findSecrets(value).length ? "" : value;
  } catch {
    return "";
  }
}

/** A checkout hint only. The caller still verifies the project and repository. */
export function checkoutHint(dir) {
  const origin = gitLine(dir, "config", "--local", "--no-includes", "--get-all", "remote.origin.url");
  const repository = /^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}?)(?:\.git)?\/?$/.exec(origin)?.[1];
  if (!repository || /\/\.{1,2}$/.test(repository)) return "";
  const head = gitLine(dir, "rev-parse", "--verify", "HEAD");
  return `Local checkout suggests repository "${repository}"` +
    (/^[0-9a-f]{40}(?:[0-9a-f]{24})?$/.test(head) ? `, head_sha "${head}"` : "") + ". ";
}

/** The checked-out branch, when it is a plain branch name: never a detached HEAD, never text to inject. */
export function currentBranch(dir) {
  const out = gitLine(dir, "symbolic-ref", "--short", "-q", "HEAD");
  return /^[A-Za-z0-9][A-Za-z0-9._/-]{0,199}$/.test(out) && !out.includes("..") && out !== "HEAD" ? out : null;
}

/** The branch when it is one task's work (not a trunk), else null. */
export function workingBranch(dir) {
  const b = currentBranch(dir);
  return b && !TRUNKS.has(b.toLowerCase()) ? b : null;
}

/** What Claude is asked to do before finishing on a working branch (Hookie #767). */
export function handoffInstruction(project, branch) {
  return `Skip the session handoff unless you have a verified matching task with write access and your own authorized active session ` +
    `for project_id ${JSON.stringify(project.project_id)} and branch ${JSON.stringify(branch)}. ` +
    `Call end_session only for that session_id. In handoff_note give the commit or uncommitted state, what changed, ` +
    `tests and any failures, and what remains. Leave out secrets, session handles, raw logs and private text.`;
}
