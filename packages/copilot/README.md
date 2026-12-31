# Hookie for GitHub Copilot

Hookie is the agent brain for your projects: memory, decisions and documents that every agent shares,
plus forms, webhooks and durable workflows. This plugin connects your agent to Hookie's MCP server and
adds skills for working with all of it.

## Install

| Agent tool | Install |
| --- | --- |
| Codex | `codex plugin marketplace add Cusack-Enterprise-Software/HookieAI-Plugin`, then install **hookie** from `/plugins` |
| OpenCode | add `"@hookieai/opencode"` to `plugin` (OpenCode 1) or `plugins` (OpenCode 2) in `opencode.json` |
| Antigravity | `agy plugin install ./packages/antigravity` from a clone of the repository |
| Cursor | From a checkout, add `packages/cursor` as a local plugin or use its `mcp.json` in Cursor settings |
| Factory Droid | `droid plugin marketplace add Cusack-Enterprise-Software/HookieAI-Plugin`, then `droid plugin marketplace list` and `droid plugin install hookie@<registered-name>` |
| GitHub Copilot | `copilot plugin marketplace add Cusack-Enterprise-Software/HookieAI-Plugin`, then `copilot plugin install hookie@hookie` |
| Kiro | In Powers, choose Add Custom Power, import from a folder and select the unpacked Kiro plugin directory |
| Claude | `/plugin marketplace add Cusack-Enterprise-Software/HookieAI-Plugin`, then `/plugin install hookie@hookie` |

The first Hookie call opens Hookie's sign-in in your browser. Full steps for each tool:
https://docs.hookie.ai/agent-plugins

## Skills

- **hookie-connect**: check the connection, sign-in and access level, and set Hookie up by hand in any
  agent tool.
- **hookie-context**: resume a linked task or load the project overview, search its knowledge
  before guessing, and record decisions and durable facts.
- **hookie-brain**: memories, decisions, documents, knowledge search, duplicate review and the
  knowledge graph.
- **hookie-webhooks**: endpoints, rules, destinations, deliveries and replays, ingest keys, database,
  WebSocket and cron sources, AI triggers and the customer portal.
- **hookie-workflows**: durable multi-step workflows (AI calls, AI agents, branches, waits, delays),
  templates and run history.
- **hookie-forms**: forms on any site with Hookie as the backend: fields, spam protection, markup for
  your framework, and where submissions go.
- **hookie-data**: records and their history, saved views, workspace tables and dashboards, and
  read-only queries on a connected Postgres database.
- **hookie-delivery**: pick up another agent's handoff from an issue or branch. Review the
  matching commit, checks, deployments, incidents and any stale or conflicting decisions.
- **hookie-setup**: link the repository to a Hookie project. It writes `.hookie/project.json` (no
  credentials), scaffolds `agentic-context/`, and writes one managed instructions block into `AGENTS.md`
  and `CLAUDE.md` so every agent tool on the repository reads the same rules.
- **agentic-context**: keep the repository's `agentic-context/` folder current with every change.
- **hookie-sync**: send hand edits in `agentic-context/` to Hookie and write Hookie's newer files into the
  working tree, to commit with the work.
- **hookie-status**: the linked project, its repository sync, trackers and pending memory proposals.

## What it connects to and runs

- **Hookie's MCP server** at `https://app.hookie.ai/mcp`. You sign in with your own Hookie account
  (OAuth with dynamic client registration); the plugin never asks for, stores or sends a token. A new
  agent starts read-only, and you widen its access in the Hookie console. Every call goes to
  `app.hookie.ai` only.
- **Two small Node scripts**, run only when a skill asks for them and only on files in your repository:
  `hookie-sync/scripts/manifest.mjs` hashes the files in `agentic-context/` (it reads them and prints
  hashes; it writes nothing and makes no network call), and `hookie-setup/scripts/write-block.mjs` writes
  the managed block into `AGENTS.md` and `CLAUDE.md` (no network call). Neither has dependencies.
- **Templates** copied into your repository by `hookie-setup` when you ask: `agentic-context/README.md`,
  `agentic-context/DECISIONS.md`, and, only if you agree, a GitHub Actions check for `agentic-context/`.

Nothing is sent to Hookie except what a skill sends through Hookie's tools. The skills check that text
for credentials first and replace any with `[REDACTED: …]`, and they ask before anything that deletes
data or resends events.

## Links

- Website: https://hookie.ai
- Documentation: https://docs.hookie.ai
- Privacy policy: https://hookie.ai/legal/privacy
- Terms of service: https://hookie.ai/legal/terms
- Source: https://github.com/Cusack-Enterprise-Software/HookieAI-Plugin

Licensed under the Apache License 2.0.
