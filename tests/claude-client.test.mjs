import assert from "node:assert/strict";
import { cpSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { verifyClaude, compareClaude } from "../scripts/check-claude.mjs";
import { ROOT, version } from "../scripts/portable.mjs";

test("Claude must install and toggle only the intended user plugin with the hosted MCP server", () => {
  const item = { id: "hookie@hookie", scope: "user", enabled: true, version: version(), installPath: "isolated",
    mcpServers: { hookie: { type: "http", url: "https://app.hookie.ai/mcp" } } };
  const check = rows => verifyClaude(rows, "isolated", true);
  check([{ id: "fixture@builtin" }, item]);
  for (const rows of [[], [item, item], ...[
    { enabled: false }, { scope: "project" }, { version: "0.0.0" }, { installPath: "elsewhere" },
    { id: "hookie@other" }, { mcpServers: { hookie: { type: "stdio", command: "unapproved" } } },
    { mcpServers: { ...item.mcpServers, another: {} } },
  ].map(patch => [{ ...item, ...patch }])]) assert.throws(() => check(rows));
  verifyClaude([{ ...item, enabled: false }], "isolated", false);
  verifyClaude([], "isolated", null);
  assert.throws(() => verifyClaude([item], "isolated", null));
});

test("Claude cache checks reject altered lifecycle files and missing commands", t => {
  const cache = realpathSync(mkdtempSync(join(tmpdir(), "hookie-claude-copy-")));
  t.after(() => rmSync(cache, { recursive: true, force: true }));
  for (const path of [".claude-plugin", ".mcp.json", "commands", "hooks", "skills", "templates", "scripts/manifest.mjs"])
    cpSync(join(ROOT, path), join(cache, path), { recursive: true });
  assert(compareClaude(cache) > 0);
  writeFileSync(join(cache, "hooks/stop.mjs"), "changed");
  assert.throws(() => compareClaude(cache), /bytes differ/);
  cpSync(join(ROOT, "hooks/stop.mjs"), join(cache, "hooks/stop.mjs"));
  rmSync(join(cache, "commands/setup.md"));
  assert.throws(() => compareClaude(cache), /file list/);
});
