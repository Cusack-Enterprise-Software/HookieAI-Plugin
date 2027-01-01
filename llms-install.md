# Connect Hookie using MCP

Hookie runs a remote Streamable HTTP service at `https://app.hookie.ai/mcp`.
Choose one setup below. No local server, shell command, API key or authorization
header is required. Keep the user's existing servers. Merge just the Hookie entry,
ask for approval before changing settings, and leave automatic tool approval off.

## Kiro

Download the Kiro ZIP from [Hookie releases](https://github.com/Cusack-Enterprise-Software/HookieAI-Plugin/releases)
and verify its checksum against `SHA256SUMS`. Extract the ZIP. In a local
terminal, use `kiro-cli powers install ./hookie` from the folder containing
the extracted directory. Check the path first so Kiro uses the local copy.
You can also import that directory in the IDE. Follow the
[Kiro installation guide](https://kiro.dev/docs/powers/installation/)
to connect the MCP server and check permissions. Approve sign-in in the browser
and confirm read access to the intended project before sharing anything.

To remove the Power locally, run `kiro-cli powers uninstall hookie`. Revoke
the connected agent in Hookie separately if you are finished using it.

## Cline

For Cline CLI 3.0.77, first check whether `hookie` is already configured.
If it is absent, run `cline mcp add hookie https://app.hookie.ai/mcp --transport streamableHttp`
and review the wizard. Leave automatic approval off. To remove the entry,
run `cline mcp remove hookie`. Check access in Hookie separately to revoke it.

For manual setup, open MCP Servers and choose Configure MCP Servers. For CLI use
`~/.cline/data/settings/cline_mcp_settings.json` or the user's configured path.
Merge [cline-mcp.json](clients/cline-mcp.json) into the settings.

```json
{
  "mcpServers": {
    "hookie": {
      "type": "streamableHttp",
      "url": "https://app.hookie.ai/mcp",
      "disabled": false,
      "autoApprove": []
    }
  }
}
```

Reload the server and choose **Authorize OAuth**. The
[Cline MCP guide](https://docs.cline.bot/mcp/configuring-mcp-servers)
covers CLI and extension settings.

## Zed

Merge [zed-mcp.json](clients/zed-mcp.json) under `context_servers` in Zed settings.
Open the Agent panel and follow the server sign-in prompt.
See [Zed remote servers](https://zed.dev/docs/ai/mcp).

## Kilo Code

Merge [kilo-mcp.json](clients/kilo-mcp.json) under `mcp` in the selected
Kilo configuration. Global settings live in `~/.config/kilo/kilo.jsonc`.
Kilo CLI 7.11.3 reads this file. Run `kilo debug config --pure` locally to
check the resolved Hookie entry. Keep the output private because it may
include other settings. Use the [MCP panel](https://kilo.ai/docs/features/mcp/using-mcp-in-kilo-code)
to sign in.

## Windsurf Cascade, Devin CLI and JetBrains Junie

All three accept [remote-mcp.json](clients/remote-mcp.json). Merge only the
`hookie` entry into the existing `mcpServers` object. Check for a shared
configuration before adding the same server in two clients.

- In [Windsurf Cascade](https://docs.devin.ai/windsurf/plugins/cascade/mcp),
  use **Open MCP config file**, save and refresh the server list.
- In [Devin CLI](https://docs.devin.ai/cli/extensibility/mcp/configuration),
  open the Git project and use `.devin/mcp_config.local.json` for a local
  entry, or run `devin mcp add hookie --url https://app.hookie.ai/mcp` once.
  Run `devin mcp login hookie` to authorize. Use `devin mcp disable hookie`
  to pause the connection and `devin mcp enable hookie` to restore it.
  `devin mcp remove hookie` removes the local entry. Revoke the grant in
  Hookie to end access.
- For [Junie CLI](https://junie.jetbrains.com/docs/junie-cli-mcp-configuration.html),
  merge into `~/.junie/mcp/mcp.json` and check the `/mcp` view. Junie CLI
  26.12.2 reads this file at startup. To remove Hookie, delete only the
  `hookie` entry from `mcpServers` and restart Junie. Revoke access in
  Hookie separately.

## Continue

In a trusted workspace save [continue-mcp.yaml](clients/continue-mcp.yaml)
as `.continue/mcpServers/hookie.yaml`. Use Agent mode.
The [Continue documentation](https://github.com/continuedev/continue/blob/main/docs/customize/deep-dives/mcp.mdx)
describes the Streamable HTTP configuration. If your client cannot start
browser OAuth, remove the block and use an OAuth-capable client.
CI loads this block with Continue’s own parser and checks the HTTP transport. Browser authorization requires an interactive session.

## OpenClaw

Import the [hookie-handoff skill](clients/openclaw/hookie-handoff/SKILL.md)
or download and unpack its ZIP from the GitHub release. From the directory
containing the extracted folder, install it into your selected workspace.

```sh
openclaw skills install ./hookie-handoff
openclaw skills info hookie-handoff --json
```

OpenClaw 2026.12.25 should report the skill as eligible and visible in that
workspace. If an active Gateway could not refresh, restart it before use.
The skill contains instructions only.
Connect Hookie separately in a host that provides remote MCP with OAuth.
See the [OpenClaw skills guide](https://docs.openclaw.ai/tools/skills).

## Smoke test and removal

Complete sign-in yourself in the browser and review the workspace and scopes
before granting access. Never paste credentials into a chat or settings file.
Request a read-only test by asking “List the Hookie projects I can access.
Do not write anything.” Confirm the result contains only authorized projects.
If authorization fails, check the selected workspace and reconnect. To remove
access, revoke the connected agent in Hookie, remove its settings entry and
delete any installed skill. Check that the connection no longer works.
