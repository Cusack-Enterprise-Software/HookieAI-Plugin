# Hookie for GitHub Copilot

Hookie is the shared context engine for a project's coding agents. This plugin links a repository to a
Hookie project, so every session starts from the project's latest thread summary, recent decisions,
memories and documents, and what an agent decides is recorded back for the next one.

## Skills

- **hookie-context**: load the project's context before work, search its knowledge before guessing, and
  record decisions and durable facts in the project brain.
- **agentic-context**: keep the repository's `agentic-context/` folder current with every change: one
  `threads/NN-slug/summary.md` per piece of work, a README index and a decision log.
- **hookie-setup**: link the repository to a Hookie project. It writes `.hookie/project.json` (no
  credentials), scaffolds `agentic-context/`, and writes one managed instructions block into `AGENTS.md`
  and `CLAUDE.md` so every agent tool on the repository reads the same rules.
- **hookie-sync**: send hand edits in `agentic-context/` to Hookie and write Hookie's newer files into the
  working tree, to commit with the work.
- **hookie-status**: the linked project, its repository sync, trackers and pending memory proposals.

## What it connects to and runs

- **Hookie's MCP server** at `https://app.hookie.ai/mcp`. You sign in with your own Hookie account
  (OAuth); the plugin never asks for, stores or sends a token. A new agent starts read-only, and you widen
  its access in the Hookie console. Every call goes to `app.hookie.ai` only.
- **Two small Node scripts**, run only when a skill asks for them and only on files in your repository:
  `hookie-sync/scripts/manifest.mjs` hashes the files in `agentic-context/` (it reads them and prints
  hashes; it writes nothing and makes no network call), and `hookie-setup/scripts/write-block.mjs` writes
  the managed block into `AGENTS.md` and `CLAUDE.md` (no network call). Neither has dependencies.
- **Templates** copied into your repository by `hookie-setup` when you ask: `agentic-context/README.md`,
  `agentic-context/DECISIONS.md`, and, only if you agree, a GitHub Actions check for `agentic-context/`.

Nothing is sent to Hookie except what a skill sends through Hookie's tools: decisions, memories, thread
summaries and the text of `agentic-context/` files. The skills check that text for credentials first and
replace any with `[REDACTED: …]`.

## Links

- Website: https://hookie.ai
- Documentation: https://docs.hookie.ai
- Privacy policy: https://hookie.ai/legal/privacy
- Terms of service: https://hookie.ai/legal/terms
- Source: https://github.com/Cusack-Enterprise-Software/HookieAI-Plugin

Licensed under the Apache License 2.0.
