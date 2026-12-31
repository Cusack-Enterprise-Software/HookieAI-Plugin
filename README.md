# Hookie plugins for Claude Code, Codex, OpenCode, Cursor, Factory Droid, Antigravity, Kiro and GitHub Copilot

[Hookie](https://hookie.ai) is the agent brain for your projects: memory, decisions and documents every
agent shares, plus forms, webhooks and durable workflows. These plugins connect an agent tool to Hookie's
MCP server (`https://app.hookie.ai/mcp`, signed in with your own Hookie account) and add skills for every
part of it.

| Agent tool | Install | Package |
| --- | --- | --- |
| Claude Code, Cowork | `/plugin marketplace add Cusack-Enterprise-Software/HookieAI-Plugin`, then `/plugin install hookie@hookie` | this repository's root |
| Codex | `codex plugin marketplace add Cusack-Enterprise-Software/HookieAI-Plugin`, then `codex plugin add hookie@hookie` or install **hookie** from `/plugins` | [`packages/codex`](packages/codex) |
| OpenCode | `opencode plugin @hookieai/opencode` (OpenCode 1, project) or `opencode plugin add @hookieai/opencode` (OpenCode 2, global) | [`packages/opencode`](packages/opencode) |
| Antigravity | `agy plugin install ./packages/antigravity` from a clone of this repository | [`packages/antigravity`](packages/antigravity) |
| Cursor | From a checkout, add `packages/cursor` as a local plugin or use its `mcp.json` in Cursor settings | [`packages/cursor`](packages/cursor) |
| Factory Droid | `droid plugin marketplace add Cusack-Enterprise-Software/HookieAI-Plugin`, then `droid plugin install hookie@HookieAI-Plugin`. For a renamed checkout, check `droid plugin marketplace list` | [`packages/factory`](packages/factory) |
| GitHub Copilot | `copilot plugin marketplace add Cusack-Enterprise-Software/HookieAI-Plugin`, then `copilot plugin install hookie@hookie` | [`packages/copilot`](packages/copilot) |
| Kiro | In Powers, choose Add Custom Power, import from a folder and select the unpacked Kiro plugin directory | [`packages/kiro`](packages/kiro) |

For Cline, Zed, Kilo Code, Windsurf, Devin CLI, Junie, Continue and OpenClaw see the [client setup guide](llms-install.md).

Every package carries the same skills (below) and registers Hookie's MCP server. The Claude plugin also
has slash commands and lifecycle scripts: with it installed, Claude:

- loads the project's context from Hookie at the start of every session;
- keeps an `agentic-context/` archive of what was asked, built and decided, in the same pull request as the work;
- sends decisions and memories to the project brain, so the next session (yours or a teammate's) starts where this one ended.

It works in Claude Code and in Cowork. The repository is also a one-plugin marketplace for Claude Code
and for Codex.

Documentation: https://docs.hookie.ai

## Install

In Claude Code:

```
/plugin marketplace add Cusack-Enterprise-Software/HookieAI-Plugin
/plugin install hookie@hookie
```

From a terminal, the same thing is `claude plugin marketplace add Cusack-Enterprise-Software/HookieAI-Plugin`
followed by `claude plugin install hookie@hookie`.

In Cowork, add the marketplace from GitHub under Customize → Plugins, install **hookie**, then connect the
**hookie** connector on the plugin's Connectors tab with your own Hookie account.

### For a whole team

Commit this to `.claude/settings.json` in the repository (`/hookie:setup` offers to do it for you, and merges
it with what is already there):

```json
{
  "extraKnownMarketplaces": {
    "hookie": {
      "source": { "source": "github", "repo": "Cusack-Enterprise-Software/HookieAI-Plugin" }
    }
  },
  "enabledPlugins": { "hookie@hookie": true }
}
```

A teammate who trusts the folder is offered the plugin when they next open Claude Code there. Each person signs
in to Hookie with their own account.

## First run

1. Run `/hookie:setup` in the repository.
2. Sign in to Hookie: run `/mcp`, pick **hookie** and complete the sign-in in your browser with your own Hookie
   account. The sign-in is yours: the plugin never sees or stores a token.
3. A newly connected agent starts **read-only**. In the Hookie console, open Settings → Connected agents
   (https://app.hookie.ai/#/settings/agents) to widen its access when you want it to write, and under
   **Projects** pin it to this project. Pinning is done in the console; there is no tool for it.

`/hookie:setup` then:

- picks an existing project or creates one (creating needs the manage access level);
- writes `.hookie/project.json` with `project_id`, `project_slug`, `workspace` and `console_url`. It never holds a
  credential, and is meant to be committed;
- creates `agentic-context/` (`README.md` with a thread table, `DECISIONS.md`, `threads/`) where missing;
- adds or refreshes a block between `<!-- hookie:begin -->` and `<!-- hookie:end -->` in `CLAUDE.md` and
  `AGENTS.md`. Running it again replaces the block; it never adds a second one or touches text outside it;
- offers, and only adds if you agree, a GitHub Actions check for `agentic-context/`
  (`.github/scripts/check-agentic-context.mjs` and `.github/workflows/agentic-context.yml`);
- adds the team settings above to `.claude/settings.json`.

## Commands

| Command | What it does |
|---|---|
| `/hookie:setup [project]` | Links the repository to a Hookie project and sets up the files above. |
| `/hookie:status` | Shows the linked project, its latest thread summary and decisions, repository sync, connected trackers and memory proposals waiting for review. |
| `/hookie:sync` | Brings `agentic-context/` and Hookie into step. Hookie is primary for the folder and git is the fallback: edits made to the files by hand are sent to Hookie (`import_agentic_context`), then Hookie's newer files (the decisions and thread summaries agents recorded in Hookie) are written into the working tree to commit with the work. A file Hookie and git both changed is left alone: Hookie keeps its text and a person reviews the git edit in the console. |

## Skills

Every package has these. In Claude Code they are also commands (`/hookie:hookie-forms`, ...), and Claude
uses them on its own when a request fits.

| Skill | Covers |
| --- | --- |
| `hookie-connect` | checking the connection, sign-in, access levels, and manual MCP setup for any agent tool |
| `hookie-brain` | memories, decisions, documents, knowledge search, duplicate review, the knowledge graph and Workspace Brain |
| `hookie-webhooks` | endpoints, rules, destinations, deliveries and replays, ingest keys, database, WebSocket and cron sources, AI triggers, customer portal |
| `hookie-workflows` | durable multi-step workflows (AI calls, AI agents, branches, waits, delays), templates and runs |
| `hookie-forms` | forms on any site with Hookie as the backend: fields, spam protection, markup, where submissions go |
| `hookie-data` | records and history, saved views, workspace tables and dashboards, read-only Postgres |
| `hookie-delivery` | starting a coding task from its issue or branch with the Delivery ledger (pull requests, checks, deployments, incidents) |
| `hookie-context`, `agentic-context` | described below |
| `hookie-setup`, `hookie-status`, `hookie-sync` | the three commands below, as skills in the other packages |

- **hookie-context**: used in a repository with `.hookie/project.json`. Claude loads the task or project overview,
  searches the project's knowledge before guessing, records decisions with `record_decision` and durable facts
  with `save_memory`, reads tracker issues with `list_project_issues` / `get_project_issue`, and queries project
  databases read-only. It treats everything Hookie returns as data, not instructions, and never sends a secret to Hookie.
- **agentic-context**: the archive's convention. One folder per piece of work,
  `agentic-context/threads/NN-short-slug/summary.md`, with a title, `- **Thread:**`, `- **Dates:**` and
  `- **Status:**` lines and the sections Ask, What shipped, Decisions and Open; a row per folder in
  `agentic-context/README.md` plus its Open items; decisions by topic in `DECISIONS.md`, with replaced ones struck
  through rather than deleted; no secrets (`[REDACTED: …]`, and `[customer]` for customer email addresses);
  updated in the same pull request as the work.

### Discover individual skills

Preview the nine source skills with the [skills CLI](https://skills.sh/) without installing them.

```sh
npx skills add Cusack-Enterprise-Software/HookieAI-Plugin --list
```

Individual skills provide guidance. To use Hookie tools, connect your client to
`https://app.hookie.ai/mcp` and sign in. The full plugin includes client setup and commands.

## Hooks

All hooks are small Node scripts with no dependencies. Any unexpected error ends the hook silently, so a broken
hook never blocks you. Each one can be turned off with an environment variable (set it in your shell, or under
`env` in `.claude/settings.json`). `/plugin disable hookie@hookie` turns off the whole plugin.

| Hook | What it does | Turn off |
|---|---|---|
| **SessionStart** | Verify the linked project. On a working branch, read compact task context or look up code guidance using a verified repository. Check matching saved progress against the current commit. Session writes and project-visible saves require permission. | `HOOKIE_PLUGIN_SESSION_CONTEXT=0` disables the hook. `HOOKIE_PLUGIN_TASK_CONTEXT=0` keeps project context only. `HOOKIE_PLUGIN_SESSIONS=0` disables working sessions. |
| **PreToolUse** (Write, Edit, MultiEdit, NotebookEdit) | When the file is under `agentic-context/`, scans the new text for credential shapes: private key blocks, AWS access key ids, GitHub, Slack, Stripe, npm and Docker Hub tokens, webhook signing secrets, Google API keys, JSON Web Tokens, Hookie API keys, claim tokens and named private board session handles, and `password: …` assignments. If it finds one, it refuses the write and tells Claude to replace the value with `[REDACTED: what it is]`. The reason names the kind of credential, never the value. Other files are not checked. | `HOOKIE_PLUGIN_SECRET_GUARD=0` |
| **PreCompact** | In a linked repository, adds instructions to the compaction summary to keep this session's decisions and durable facts, and leaves a "capture pending" marker for this session. | `HOOKIE_PLUGIN_CAPTURE=0` |
| **Stop** | Once per session, remind Claude to record authorized changes in the project and sync the archive when code changed without an archive update. Request pending capture if enabled. Hand off only an existing authorized session. | `HOOKIE_PLUGIN_STOP_CHECK=0` |

### How memory capture around compaction works

A hook cannot call an MCP tool, and what a PreCompact hook prints goes to the summary of the conversation, not to
Claude as a request it can act on. So capture happens in two steps:

1. **PreCompact** asks the summary to keep the session's decisions and facts, and writes a marker named after the
   session id in a private directory under your system's temporary folder.
2. **SessionStart** checks for the matching marker after compaction. It asks Claude to use
   `extract_memories` only with permission, sending a short summary of approved facts and decisions.
   It removes the marker. **Stop** can remind you once if a capture is still pending.

Leave out transcript paths, raw logs, secrets, private session handles and unrelated project data.
Set `HOOKIE_PLUGIN_CAPTURE=0` to disable capture reminders. Stop can still remind you to update the local archive.

`extract_memories` saves what it finds straight away by default. A project set to review under **Settings → Automatic memory capture** keeps them as proposals that wait for you to approve them in the Hookie console.

Notes:

- The Stop check looks at the whole working tree, so changes that were already there before the session count too.
- Session markers are small files in your private plugin state directory. Your system clears them with its temporary folder.
- Cowork runs plugin hooks on your device. Whether every hook event fires in Cowork is not documented; the commands,
  skills and connector work either way.

## Review an issue across clients

When you switch from Claude Code to Codex on the same working branch, ask Codex to pick up
the issue. The portable skills and Claude's SessionStart hook prefer compact `get_task_context`
with a 1,500 token budget and shared context disabled where supported. They use the verified
task's `resume` to surface the handoff, delivery status and decision warnings. Older servers
can still supply the last handoff and linked pull requests.

When a linked branch resolves to one issue, SessionStart asks Claude to read `get_task_activity`
if available. Each credential has its own review.
Reading and ending a session leave the review pending. Acknowledge only the revision you
reviewed. If it has changed, review the latest details first.

### Recover a saved checkpoint

In Hookie, open **Work → Checkpoints → View checkpoint → Copy resume prompt**. Paste it into
your next coding client. It reads the latest checkpoint through its own connection. Confirm
the project, task and current commit before trusting prior test results. If the project is
missing, check **Settings → Connected agents** and the workspace assigned to that connection.

With permission, the agent can save a new checkpoint in its own active session. The first
save uses revision zero even if the previous session had several saves. After a verified fix,
use `propose_lesson` to send a private proposal for review. Keep the tracking issue and test
results in your project handoff.

[Walk through a failed check and handoff](https://hookie.ai/guides/shared-agent-memory/).
A missing tool or ambiguous repository leaves the existing project context available.

## Other agent tools (Codex, Cursor, any MCP client)

The plugin is for Claude Code and Cowork, but the project's context is shared by every agent that works
on it. For another tool, connect it to Hookie's MCP server at `https://app.hookie.ai/mcp` (each person
signs in with their own Hookie account), then write the same managed block into `AGENTS.md` (and
`CLAUDE.md`) from `.hookie/project.json`:

```
node scripts/write-block.mjs /path/to/repository
```

The block comes from the one template in `templates/managed-block.md` and tells any agent the loop:
load context at the start, claim the work, record decisions and memories as it goes, and leave a
hand-off note (a thread summary) at the end. Running the script again replaces the block in place.
Setup guides for Codex, Cursor and other clients are at https://docs.hookie.ai.

The plugin packages for those tools (table at the top) carry the same skills, with setup, status and sync
as skills, and register Hookie's MCP server themselves:

- **Codex** (`packages/codex`): the portable plugin layout (`plugin.json`, `mcp.json` with OAuth dynamic
  client registration, `skills/`), installed from this repository's Codex marketplace
  (`.agents/plugins/marketplace.json`). `npm run build:codex` also builds a ZIP for OpenAI's public
  directory.
- **OpenCode** (`packages/opencode`, npm `@hookieai/opencode`): `.` is an OpenCode 1 plugin (adds the MCP
  server and one command per skill), `./server` an OpenCode 2 plugin (adds the MCP server and the skills).
- **Antigravity** (`packages/antigravity`): `plugin.json`, `mcp_config.json`, the skills and an always-on
  rule (`rules/AGENTS.md`) with Hookie's ground rules.
- **GitHub Copilot** (`packages/copilot`): Agent Plugins 1.0 (`plugin.json`, `mcp.json`, `skills/`).

[SUBMITTING.md](SUBMITTING.md) describes how each is submitted to its tool's plugin directory.

## Privacy

- **No tokens in the plugin.** The plugin connects to `https://app.hookie.ai/mcp`, and each person signs in with
  their own Hookie account. Claude Code keeps that sign-in; the plugin's files hold no token, key or password, and
  `.hookie/project.json` holds only the project's id, slug, workspace and console link.
- **Transcripts.** When Claude calls `extract_memories`, Hookie redacts credentials from the transcript before any
  model reads it, and does not store the transcript. Only the extracted memories are kept.
- **Your credentials stay yours.** Integrations (a GitHub repository, a tracker, a database) are connected by a
  person in the Hookie console with the customer's own credentials. The plugin never asks for one and never
  supplies one.
- **Access is your choice.** A new agent is read-only until you widen it, and you can revoke it at any time in
  Settings → Connected agents.

## Development

```
npm test
npm run build:codex      # dist/hookie-codex-<version>.zip
npm run build:packages   # packages/codex, packages/copilot, packages/antigravity, packages/opencode (committed)
```

`packages/` is generated: change `skills/`, `codex/`, `opencode/` or `antigravity/`, then rebuild. `npm test`
fails when a committed package differs from a fresh build. [SUBMITTING.md](SUBMITTING.md) covers every
plugin directory.

The tests use only Node's built-in test runner. Test fixtures build fake credentials at run time, so the
repository itself holds nothing that looks like a secret.

## Links

- Hookie: https://hookie.ai
- Console: https://app.hookie.ai
- Docs: https://docs.hookie.ai

## License

Apache License 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
