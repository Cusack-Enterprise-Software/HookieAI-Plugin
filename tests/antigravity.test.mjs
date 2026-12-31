import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { checkArchive, checkReport } from "../scripts/check-antigravity.mjs";

test("Antigravity must load the intended manifest, all skills, the rule and just one MCP server", () => {
  const components = { agents: 0, hooks: 0, mcpServers: 1, rules: 1, sidecars: 0, skills: 12, themes: 0 };
  const report = { name: "hookie", manifest: "plugin.json", agentPluginsSpec: false, components, findings: [] };
  checkReport(report);
  for (const patch of [
    { name: "another" }, { manifest: "marketplace.json" }, { agentPluginsSpec: true },
    { findings: [{ severity: "warning" }] }, { findings: [{ severity: "error" }] },
    { components: { ...components, skills: 11 } }, { components: { ...components, rules: 0 } },
    { components: { ...components, hooks: 1 } }, { components: { ...components, mcpServers: 2 } },
  ]) assert.throws(() => checkReport({ ...report, ...patch }));
});

test("Check the exact release ZIP digest before passing any archive to the CLI", () => {
  const bytes = Buffer.from("zip fixture");
  const file = "hookie-antigravity-1.0.0.zip";
  const line = createHash("sha256").update(bytes).digest("hex") + "  " + file + "\n";
  assert.equal(checkArchive("v1.0.0", line, bytes), file);
  assert.throws(() => checkArchive("v1.0.0", line, Buffer.from("changed")));
  assert.throws(() => checkArchive("v1.0.0", line + line, bytes));
  assert.throws(() => checkArchive("v1.0.1", line, bytes));
  assert.throws(() => checkArchive("../v1.0.0", line, bytes));
});
