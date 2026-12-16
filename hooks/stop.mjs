#!/usr/bin/env node
// Stop: at most once per session, in a repository linked to Hookie, keep
// Claude working for one more step when something was left undone:
//
//   - code changed (git status shows changes outside agentic-context/ and
//     .hookie/) but nothing under agentic-context/ did: ask Claude to record
//     the work in Hookie (a thread summary, which is also the hand-off note,
//     and decisions), write Hookie's rendering of agentic-context/ into the
//     working tree (/hookie:sync), and call extract_memories. Without the
//     Hookie tools, git is the fallback: Claude edits the folder directly;
//   - otherwise, when a compaction left a memory capture pending: ask Claude
//     to call extract_memories;
//   - on a working branch, whenever code changed: also ask Claude to end its
//     Hookie working session with a hand-off note for the next agent (#767).
//     Off: HOOKIE_PLUGIN_SESSIONS=0.
//
// Never when stop_hook_active is true (no loops). Off: HOOKIE_PLUGIN_STOP_CHECK=0.
import { execFileSync } from "node:child_process";
import { readInput, projectDir, readProject, safeSessionId, hasMarker, hasPendingCapture, setMarker, clearMarker, emit, guard, disabled, captureInstruction, workingBranch, handoffInstruction } from "./lib.mjs";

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

  const branch = disabled("HOOKIE_PLUGIN_SESSIONS") || disabled("HOOKIE_PLUGIN_TASK_CONTEXT") ? null : workingBranch(dir);
  const handoff = branch && code.length ? `${handoffInstruction(project, branch)} ` : "";

  let reason;
  if (code.length && !archive.length) {
    reason =
      `Hookie: code changed in this repository but agentic-context/ did not. Hookie is primary for agentic-context/ and git is the fallback. Before finishing: ` +
      `only if authorized for this verified project, record this work in Hookie with save_memory (project_id ${JSON.stringify(project.project_id)}, kind "thread_summary", memory_key "thread:NN-short-slug" for the next free number, ` +
      `content starting "# Title" then - **Thread:**, - **Dates:**, - **Status:** lines and the sections Ask, What shipped, Decisions, Open; this is also the hand-off note for the next agent) ` +
      `and each new decision with record_decision (memory_key "decision:<topic>:<short-slug>"); then run the /hookie:sync steps so Hookie's files are written into agentic-context/ to commit with the work. ` +
      `If disconnected and authorized to archive locally, add threads/NN-short-slug/summary.md, its row in agentic-context/README.md, and new decisions in agentic-context/DECISIONS.md. ` +
      `Exclude secrets, session handles, raw logs and private text. ` +
      (capture ? `${captureInstruction(project)} ` : "") +
      handoff +
      `If this work has nothing worth archiving (a typo, a dependency bump), say so in one line and finish.`;
  } else if (pending) {
    reason = `Hookie: this session was compacted before its memories were captured. ${captureInstruction(project)}` + (handoff ? ` ${handoff.trim()}` : "");
  } else if (handoff) {
    reason = `Hookie: before finishing, leave a hand-off note. ${handoff.trim()}`;
  } else {
    return;
  }

  // No marker, no ask: without it the check could repeat at every stop.
  if (!setMarker(sid, "stop-asked")) return;
  clearMarker(sid, "pending-capture");
  emit({ decision: "block", reason });
});
