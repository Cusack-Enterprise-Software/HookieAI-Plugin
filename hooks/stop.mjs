#!/usr/bin/env node
// Stop: at most once per session, in a repository linked to Hookie, keep
// Claude working for one more step when something was left undone:
//
//   - code changed (git status shows changes outside agentic-context/ and
//     .hookie/) but nothing under agentic-context/ did: ask Claude to update
//     the archive and to call extract_memories;
//   - otherwise, when a compaction left a memory capture pending: ask Claude
//     to call extract_memories.
//
// Never when stop_hook_active is true (no loops). Off: HOOKIE_PLUGIN_STOP_CHECK=0.
import { execFileSync } from "node:child_process";
import { readInput, projectDir, readProject, safeSessionId, hasMarker, hasPendingCapture, setMarker, clearMarker, emit, guard, disabled, captureInstruction } from "./lib.mjs";

/** Paths git reports as changed (staged, unstaged or untracked), or null outside a git work tree. */
function gitChanges(dir) {
  let out;
  try {
    out = execFileSync("git", ["status", "--porcelain=v1", "-z", "--untracked-files=all"], {
      cwd: dir,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 5000,
      maxBuffer: 16 * 1024 * 1024,
    });
  } catch {
    return null;
  }
  const entries = out.split("\0");
  const paths = [];
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (e.length < 4) continue;
    const xy = e.slice(0, 2);
    paths.push(e.slice(3));
    if (xy[0] === "R" || xy[0] === "C") i++; // the next entry is the rename's source
  }
  return paths;
}

const underAc = (p) => p === "agentic-context" || p.startsWith("agentic-context/");
const underHookie = (p) => p === ".hookie" || p.startsWith(".hookie/");

guard(() => {
  if (disabled("HOOKIE_PLUGIN_STOP_CHECK")) return;
  const input = readInput();
  if (input.stop_hook_active === true) return;
  const dir = projectDir(input);
  const project = readProject(dir);
  if (!project) return;
  const sid = safeSessionId(input);
  if (!sid || hasMarker(sid, "stop-asked")) return;

  const marked = hasMarker(sid, "pending-capture");
  const capture = !disabled("HOOKIE_PLUGIN_CAPTURE") && (!marked || hasPendingCapture(sid, project));
  const pending = marked && capture;
  const changes = gitChanges(dir) || [];
  const code = changes.filter((p) => !underAc(p) && !underHookie(p));
  const archive = changes.filter(underAc);

  let reason;
  if (code.length && !archive.length) {
    reason =
      `Hookie: code changed in this repository but agentic-context/ did not. Before finishing: ` +
      `add or update agentic-context/threads/NN-short-slug/summary.md for this work (title, - **Thread:**, - **Dates:**, - **Status:**, ` +
      `then Ask, What shipped, Decisions, Open), add its row to the thread table in agentic-context/README.md and refresh Open items, ` +
      `and add each new decision to agentic-context/DECISIONS.md under its topic; never write a secret there. ` +
      (capture ? `${captureInstruction(project, input.transcript_path)} ` : "") +
      `If this work has nothing worth archiving (a typo, a dependency bump), say so in one line and finish.`;
  } else if (pending) {
    reason = `Hookie: this session was compacted before its memories were captured. ${captureInstruction(project, input.transcript_path)}`;
  } else {
    return;
  }

  // No marker, no ask: without it the check could repeat at every stop.
  if (!setMarker(sid, "stop-asked")) return;
  clearMarker(sid, "pending-capture");
  emit({ decision: "block", reason });
});
