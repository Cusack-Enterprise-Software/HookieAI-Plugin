# Changelog

## 0.6.1

- Package remote MCP settings for Windsurf Cascade, Devin CLI, Junie and Continue. Verify the Continue YAML structure and build the Cline review logo in the release job.

## 0.6.0

- Add a Kiro Power, standalone OpenClaw handoff skill, Cline, Zed and Kilo settings, Cline review form and reproducible release builds.

## 0.5.0

- Add native Cursor, Factory Droid and GitHub Copilot catalogs. Package twelve portable skills and the hosted OAuth connection without Claude hooks.
- Validate client installs, public discovery and release contents in CI. Attach checksums and review material to releases and publish the verified OpenCode tarball.

## 0.4.0

- Recover a matching checkpoint against the receiving checkout. Use code context on a verified repository before opening a pull request. Project-visible saves require permission.
- Review related code and decisions, check confidence and propose a verified fix for private review. Keep issue links in project handoffs.
- Keep private session handles and raw transcript paths out of hook reminders. Request approved summaries for memory capture. The Stop hook only asks to close an existing session.

## 0.3.5

- Start linked branches with compact task context. The hook and portable skills prioritize the
  latest handoff, delivery status and decision warnings when another agent resumes the work.
  Handoffs include the commit, test results and open work. Older servers can still return
  their existing handoffs. Reviews stay pending.
- Respect `HOOKIE_PLUGIN_TASK_CONTEXT=0` when the Stop hook asks for a session handoff.
- Fix skill discovery for `agentic-context` by correcting its YAML description.

## 0.3.4

On a linked working branch, ask for changes since the last explicit issue review when Hookie offers the tool. Portable skills explain how to resume safely, respect another agent's claim and handle stale reviews. Reading leaves the review pending.

## 0.3.3

Describe when to use project memory, forms, webhook recovery, workflows and dashboards across supported coding agents.

## 0.3.2

- Working sessions (Hookie #767): on a working branch, SessionStart asks Claude to call `start_session`,
  which returns the latest hand-off note left on the task and who holds the work item's claim, and Stop
  asks Claude to end the session with `end_session` and a hand-off note for the next agent. Off with
  `HOOKIE_PLUGIN_SESSIONS=0`.
- The hookie-delivery skill covers sessions, hand-off notes and work item claims across factories.

## 0.3.1

- SessionStart on a working branch also asks Claude to call `get_task_context` (Hookie #765) with that branch:
  the task's issue and links, its pull requests, the latest failed check and the project's conventions.
  Off with `HOOKIE_PLUGIN_TASK_CONTEXT=0`. Only a plain branch name (letters, digits, `.`, `_`, `/`, `-`) is
  ever put in the prompt.
- The hookie-context skill asks for the delivery tags on memories: `convention`, `gotcha`, `runbook`, `adr`.
- `/hookie:setup` creates a new project as a Delivery project (hookie-ai #761), the type made for a repository
  coding agents work on.

## 0.3.0

- Seven capability skills, in every package and in the Claude plugin: `hookie-connect` (connection,
  sign-in, access levels, manual setup per agent tool), `hookie-brain` (memories, decisions, documents,
  knowledge search, graph), `hookie-webhooks` (endpoints, rules, destinations, deliveries, sources,
  triggers, portal), `hookie-workflows` (durable workflows, AI agents, templates, runs), `hookie-forms`
  (forms on any site, field changes with preview), `hookie-data` (records, workspace tables, dashboards,
  read-only Postgres) and `hookie-delivery` (task context and the Delivery ledger, where offered).
- Codex: `packages/codex` in the portable layout with `mcp.json` (OAuth, dynamic client registration),
  installable from this repository with `codex plugin marketplace add` (`.agents/plugins/marketplace.json`).
- OpenCode: `@hookieai/opencode` now works on OpenCode 1 (`.`: MCP server plus one command per skill)
  and OpenCode 2 (`./server`: MCP server plus skills).
- Antigravity: an always-on rule (`rules/AGENTS.md`) with Hookie's ground rules.
- One description and three example prompts for every listing, covering the whole product.

## 0.2.0

- Hookie is primary for `agentic-context/` and git is the fallback (hookie-ai #768). `/hookie:sync` sends
  edits made by hand to Hookie's copy of the folder (`import_agentic_context`) and writes Hookie's newer
  files into the working tree (`get_agentic_context`); a file both changed is left for a person to review.
  `scripts/manifest.mjs` hashes the folder the way Hookie does.
- The Stop hook asks Claude to record the work in Hookie (a thread summary, which is the hand-off note,
  and decisions) and sync, and falls back to editing the folder when Hookie is not connected.
- One managed block for `CLAUDE.md` and `AGENTS.md`, with the loop every agent follows: load context,
  claim the work, write back, leave a hand-off note (hookie-ai #769). `scripts/write-block.mjs` writes it
  for Codex, Cursor and other MCP clients.
- The `agentic-context/` templates and skill describe Hookie first, git as the fallback.
- A Codex package for OpenAI's plugin directory: `node scripts/build-codex.mjs` builds a skills-only ZIP
  (setup, status and sync as skills; no hooks) from this repository. `SUBMITTING.md` covers both
  directories' submission steps.
- Packages for GitHub Copilot (Agent Plugins 1.0, for awesome-copilot), Antigravity (its Marketplace)
  and OpenCode (npm `@hookieai/opencode`, an OpenCode 2 server plugin), built into `packages/` by
  `npm run build:packages` from the same portable skills; `SUBMITTING.md` covers each directory.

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
