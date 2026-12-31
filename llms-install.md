# Connect Hookie using MCP

Hookie runs a remote Streamable HTTP service at `https://app.hookie.ai/mcp`.
Choose one setup below. No local server, shell command, API key or authorization
header is required. Keep the user's existing servers. Merge just the Hookie entry,
ask for approval before changing settings, and leave automatic tool approval off.

## Cline

Open MCP Servers in Cline and choose Configure MCP Servers. For CLI use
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
Use the [MCP panel](https://kilo.ai/docs/features/mcp/using-mcp-in-kilo-code)
to sign in.

## OpenClaw

Import the [hookie-handoff skill](clients/openclaw/hookie-handoff/SKILL.md)
or its ZIP from the GitHub release. The skill contains instructions only.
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
