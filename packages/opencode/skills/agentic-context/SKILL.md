---
name: agentic-context
description: Use when finishing a piece of work in a repository that has an agentic-context/ folder, or when asked to archive a thread, record a decision or update agentic-context. Describes the folder's convention: one thread folder per piece of work, a README index and a decision log, kept in the same pull request as the work.
---

# The agentic-context convention

`agentic-context/` is the project's memory: what was debated, proposed and decided while it was built.
It is committed with the code and read by the next person or agent who touches the same area. If it
disagrees with the code, the code is right.

## Layout

```
agentic-context/
  README.md          index: a thread table with one row per folder, then Open items
  DECISIONS.md       decisions grouped by topic
  threads/
    01-short-slug/
      summary.md     required
      transcript.md  optional, when the work came from a conversation
```

## Hookie first, git as the fallback

In a repository linked to Hookie (`.hookie/project.json`), Hookie is primary for this folder:

- record the thread summary in Hookie with `save_memory` (kind `thread_summary`, memory_key
  `thread:NN-short-slug`, the same text as `summary.md` below) and each decision with `record_decision`
  (memory_key `decision:<topic>:<short-slug>`). Hookie writes them into its copy of the folder: the
  summary file, its README row and the DECISIONS.md line;
- then follow the `hookie-sync` skill: it sends edits you made to the files by hand to Hookie and writes Hookie's
  files into the working tree, to commit with the work;
- if Hookie answers `conflict` for a file, Hookie changed it too. Leave Hookie's text alone and tell the
  user: a person reviews the git edit in the console.

Without the Hookie tools, edit the folder directly as below; Hookie reads it back from git later.

## When you finish a piece of work

Update the folder in the **same pull request** as the work.

1. **Thread folder.** Add `agentic-context/threads/NN-short-slug/summary.md`, where `NN` is the next free
   number (two or three digits) and the slug is lowercase kebab-case. Follow-up work on an existing
   folder's topic updates that folder instead of starting a new one. `summary.md` looks like this:

   ```markdown
   # Title of the work

   - **Thread:** issue, PR or conversation id
   - **Dates:** 2026-01-01 to 2026-01-03
   - **Status:** shipped | in progress | abandoned

   ## Ask
   What was asked for, in a few lines.

   ## What shipped
   PRs and issues, with one line each.

   ## Decisions
   What was decided and why.

   ## Open
   What is left.
   ```

   Add `transcript.md` when the work came from a conversation: the owner's messages verbatim, the rest
   condensed.

2. **README row.** Add the folder's row to the thread table in `agentic-context/README.md`, linking
   `threads/NN-short-slug/summary.md`, and refresh the **Open items** list.

3. **Decisions.** Add each new decision to `agentic-context/DECISIONS.md` under its topic. When a decision
   is replaced, strike it through (`~~…~~`), mark it **Superseded** and point to the new one. Never delete a
   decision.

4. **Never a secret.** Tokens, keys and passwords become `[REDACTED: what it is]`; customer email addresses
   become `[customer]`. Check every file you write to `agentic-context/` for anything that looks like a
   credential before you write it.

A change with nothing worth keeping (a typo, a dependency bump) may skip this; say so in the pull request.

## Checking it

If the repository has `.github/scripts/check-agentic-context.mjs`, run
`node .github/scripts/check-agentic-context.mjs`. It fails when a thread folder lacks a well-formed
`summary.md`, a folder is missing from the README index, or a file looks like it holds a credential.

## Sending it to Hookie

In a repository linked to Hookie, the `hookie-sync` skill sends hand edits to Hookie's copy and writes Hookie's
newer files into the working tree. Hookie keeps the marker comments it adds (`<!-- hookie:decision … -->`);
leave them in place.
