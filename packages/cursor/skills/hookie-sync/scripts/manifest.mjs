#!/usr/bin/env node
// Print the working tree's agentic-context/ files as Hookie hashes them, so
// /hookie:sync can tell which files differ from Hookie's copy without reading
// every file into the conversation.
//
//   node scripts/manifest.mjs [repository root]
//
// Prints one JSON object: { "files": { "<path inside agentic-context/>": "<sha256>" } }.
// Only regular Markdown files count; symbolic links and linked directories are
// skipped. The text is hashed as Hookie stores it: UTF-8, no byte-order mark,
// LF line endings, ending in exactly one newline. No dependencies.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, lstatSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** The text as Hookie stores it. Keep in step with normalizeText in Hookie's agentic-context-render.ts. */
export function normalizeText(text) {
  let t = text.startsWith("﻿") ? text.slice(1) : text;
  t = t.replace(/\r\n?/g, "\n").replace(/\n*$/, "");
  return t ? `${t}\n` : "";
}

export function sha256(text) {
  return createHash("sha256").update(normalizeText(text), "utf8").digest("hex");
}

export function manifest(root) {
  const base = join(resolve(root), "agentic-context");
  const files = {};
  const walk = (dir, rel) => {
    let names;
    try {
      names = readdirSync(dir).sort();
    } catch {
      return;
    }
    for (const name of names) {
      const p = join(dir, name);
      const st = lstatSync(p);
      const r = rel ? `${rel}/${name}` : name;
      if (st.isSymbolicLink()) continue;
      if (st.isDirectory()) walk(p, r);
      else if (st.isFile() && name.endsWith(".md")) files[r] = sha256(readFileSync(p, "utf8"));
    }
  };
  walk(base, "");
  return { files };
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  process.stdout.write(JSON.stringify(manifest(process.argv[2] || process.env.CLAUDE_PROJECT_DIR || process.cwd()), null, 2) + "\n");
}
