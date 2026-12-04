# Changelog

## Unreleased

- `/hookie:setup` creates a new project as a Delivery project (hookie-ai #761), the type made for a repository
  coding agents work on.

## 0.1.1

- Honor automatic transcript capture preferences across all hooks, keep pending captures tied to their project,
  and store session reminders privately.
- Sync the working copy by its content hash and check all decision pages in the linked project.
- Reject symbolic links in the archive validator and use Node 24-compatible GitHub Actions.

- Licensed under the Apache License 2.0 (was MIT), with a NOTICE file.
- Memory capture text follows Hookie's new default (hookie-ai #698): what `extract_memories` finds is saved
  straight away unless the project is set to review.

## 0.1.0 (2026-11-29)

First release.

- Connects to the hosted Hookie MCP server at `https://app.hookie.ai/mcp`. Each person signs in with their own
  Hookie account; the plugin stores no token.
- Commands: `/hookie:setup`, `/hookie:status`, `/hookie:sync`.
- Skills: `hookie-context` and `agentic-context`.
- Hooks: project context at session start, a secret guard on `agentic-context/`, memory capture around
  compaction, and a once-per-session reminder to keep `agentic-context/` current.
- Templates: an `agentic-context/` scaffold, the `CLAUDE.md` / `AGENTS.md` managed block, and a GitHub Actions
  check for `agentic-context/`.
- The repository is also a one-plugin marketplace named `hookie`.
