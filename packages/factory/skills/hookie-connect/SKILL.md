---
name: hookie-connect
description: Use when the user wants to connect this agent to Hookie, when a Hookie tool is missing or answers that sign-in or more access is needed, or when asked which Hookie access level, workspace or project this agent has. Checks the connection, explains sign-in and access levels, and gives the manual MCP setup for any agent tool.
---

# Connect this agent to Hookie

Hookie (https://hookie.ai) is a hosted service: an agent brain (project memory, decisions, documents and
a knowledge graph), forms, webhooks and durable workflows. Agents reach all of it through one remote MCP
server, `https://app.hookie.ai/mcp` (Streamable HTTP). This plugin already registers that server under
the name `hookie`; this skill is for checking it and for fixing it when it is not working.

## 1. Check the connection

Call `get_workspace`. It answers with the workspace slug, your role and the plan.

- **It works.** Confirm the workspace matches the request and any linked `.hookie/project.json`.
  To verify access, call `list_projects` and match the exact project. Call `get_project_context`
  with its `project_id` and `shared: false` where supported. Report whether the read succeeded
  without copying private content. Listing tools or projects alone cannot verify a context read.
- **Wrong workspace or missing project.** Stop on a mismatch. Never pick another project or
  create a replacement. A person can check Settings → Connected agents → Change access for this
  connection, then choose the intended workspace and project access. Recheck after the change.
- **No Hookie tools at all:** the MCP server is not enabled in this agent tool. Use the manual setup in
  step 3 for the tool you are running in.
- **It asks for sign-in (401):** the user signs in with their own Hookie account. Most agent tools open
  the sign-in in a browser on the first call, or from their MCP or plugin settings. A new account can be
  made on the same page; it starts on the Free plan.

Never ask for, accept or store a password, token or API key in chat. The sign-in is the user's own and
runs in their browser (OAuth 2.1 with PKCE; Hookie's authorization server registers the agent tool by
itself, so there is no client id or secret to configure).

## 2. Access levels

Keep connection checks **read-only** (`hookie:read`) even with broader permissions. A person
controls access in the Hookie console under Settings → Connected agents (https://app.hookie.ai/#/settings/agents).

| Level | Lets the agent |
| --- | --- |
| `hookie:read` | read projects, records, deliveries, workflows, memories and documents |
| `hookie:write` | also save memories and decisions, create endpoints, rules, destinations, forms and workflows, replay deliveries |
| `hookie:manage` | also create and delete projects, rotate keys and purge data |

Billing and platform administration are never available to an agent at any level. When a call is
refused for scope (403), say which level it needs and where to widen it; never work around it. The same
page pins an agent to chosen projects, which keeps it out of the others.

## 3. Manual setup, per agent tool

Use these only when the plugin's own registration is missing. Every one points at the same URL and signs
in through the browser.

- **Claude (the Hookie plugin) or any client that reads `.mcp.json`:**
  `{"mcpServers": {"hookie": {"type": "http", "url": "https://app.hookie.ai/mcp"}}}`
- **Codex:** `codex mcp add hookie --url https://app.hookie.ai/mcp`, then `codex mcp login hookie`.
  It writes `[mcp_servers.hookie]` with `url = "https://app.hookie.ai/mcp"` to `~/.codex/config.toml`.
- **OpenCode:** in `opencode.json`, `"mcp": {"hookie": {"type": "remote", "url": "https://app.hookie.ai/mcp"}}`,
  then `opencode mcp auth hookie`.
- **Antigravity:** in `mcp_config.json` (Agent panel → MCP servers → Manage → View raw config),
  `{"mcpServers": {"hookie": {"serverUrl": "https://app.hookie.ai/mcp"}}}`.
- **GitHub Copilot and VS Code:** `.vscode/mcp.json`,
  `{"servers": {"hookie": {"type": "http", "url": "https://app.hookie.ai/mcp"}}}`.
- **Cursor:** `.cursor/mcp.json`, `{"mcpServers": {"hookie": {"url": "https://app.hookie.ai/mcp"}}}`.

For an unattended job with no browser (a CI run), a person creates an API key in the console (Settings →
API keys) and stores it in that system's own secret store; the job sends it as `Authorization: Bearer`.
Never write the key into a repository file or into chat.

## 4. Link the repository (optional)

In a code repository, offer the `hookie-setup` skill to link it to a project (`.hookie/project.json`)
so every session starts from that project's context.
