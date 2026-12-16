#!/usr/bin/env node
// PreCompact: a hook cannot call an MCP tool, and PreCompact's output does not
// reach Claude as an instruction it can act on. What it can do:
//
//   1. Its stdout becomes extra instructions for the compaction summary, so we
//      ask the summary to keep this session's decisions and durable facts.
//   2. It leaves a marker (keyed by session_id, in the OS temp dir, never in
//      the repository). SessionStart (source "compact"), which runs right after
//      the compaction, sees the marker and tells Claude to call
//      extract_memories. If that did not happen, the Stop hook asks once.
//
// Only in a repository linked to Hookie. Never blocks the compaction.
// Off: HOOKIE_PLUGIN_CAPTURE=0.
import { readInput, projectDir, readProject, safeSessionId, setMarker, guard, disabled } from "./lib.mjs";

guard(() => {
  if (disabled("HOOKIE_PLUGIN_CAPTURE")) return;
  const input = readInput();
  const project = readProject(projectDir(input));
  if (!project) return;
  const sid = safeSessionId(input);
  if (sid) setMarker(sid, "pending-capture", JSON.stringify({ project_id: project.project_id, at: new Date().toISOString() }));
  process.stdout.write(
    `This repository is linked to the Hookie project "${project.project_slug}". ` +
      `In the summary, keep a short list of the decisions made and the durable facts learned in this session ` +
      `(what was decided and why, conventions, gotchas), one per line. Exclude credentials, session handles, raw logs, private text and tool output. ` +
      `They have not been sent to Hookie yet.`,
  );
});
