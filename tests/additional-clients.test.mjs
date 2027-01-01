import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { checkCline } from "../scripts/check-cline.mjs";
import { checkContinue, checkPowers } from "../scripts/check-kiro-continue.mjs";
import { checkKilo, checkSkill } from "../scripts/check-additional.mjs";
import { ROOT } from "../scripts/portable.mjs";

test("OpenClaw must load the visible, invocable skill from this workspace", () => {
  const markdown = readFileSync(join(ROOT, "clients/openclaw/hookie-handoff/SKILL.md"), "utf8");
  const target = join("workspace", "skills", "hookie-handoff");
  const info = {
    name: "hookie-handoff", source: "openclaw-workspace", filePath: join(target, "SKILL.md"),
    description: markdown.split("description: ")[1].split("\n")[0],
    eligible: true, disabled: false, modelVisible: true, userInvocable: true, commandVisible: true,
  };
  checkSkill(info, target, markdown);
  for (const patch of [
    { source: "openclaw-bundled" }, { name: "another" }, { description: "stale" },
    { filePath: join("other", "SKILL.md") }, { eligible: false }, { disabled: true },
    { modelVisible: false }, { userInvocable: false }, { commandVisible: false },
  ]) assert.throws(() => checkSkill({ ...info, ...patch }, target, markdown));
});

test("Kilo must resolve the intended server alongside an unchanged disabled entry", () => {
  const other = { type: "remote", url: "https://example.invalid/mcp", enabled: false };
  const { mcp: { hookie } } = JSON.parse(readFileSync(join(ROOT, "clients/kilo-mcp.json")));
  const config = { mcp: { other, hookie } };
  checkKilo(config, true);
  checkKilo({ mcp: { other } }, false);
  assert.throws(() => checkKilo(config, false));
  assert.throws(() => checkKilo({ mcp: { hookie } }, true));
  assert.throws(() => checkKilo({ mcp: { hookie, other: { ...other, enabled: true } } }, true));
  for (const patch of [
    { enabled: false }, { type: "local" }, { url: "https://example.invalid/" }, { headers: {} },
  ]) assert.throws(() => checkKilo({ mcp: { other, hookie: { ...hookie, ...patch } } }, true));
});

test("Cline must resolve the remote transport and leave unrelated permissions intact", () => {
  const { mcpServers: { hookie } } = JSON.parse(readFileSync(join(ROOT, "clients/cline-mcp.json")));
  const transport = { type: hookie.type, url: hookie.url };
  const other = { disabled: true, transport: { ...transport, url: "https://example.invalid/mcp" } };
  const config = hookie => ({ mcpServers: { other, hookie } });
  const raw = config(hookie);
  const loaded = config({ transport, disabled: false });
  const cli = config({ transport });
  const removed = { mcpServers: { other } };
  checkCline(raw, loaded, "snippet");
  checkCline(cli, cli, "cli");
  checkCline(removed, removed, "removed");
  assert.throws(() => checkCline(config({ ...hookie, autoApprove: ["write"] }), loaded, "snippet"));
  assert.throws(() => checkCline(raw, config({ transport: { ...transport, type: "sse" }, disabled: false }), "snippet"));
  assert.throws(() => checkCline(cli, config({ transport: other.transport }), "cli"));
  assert.throws(() => checkCline(cli, removed, "removed"));
  assert.throws(() => checkCline(removed, { mcpServers: {} }, "removed"));
});

test("Kiro adds and removes exactly one Hookie Power and preserves its neighbor", () => {
  const registry = (...names) => ({ installedPowers: names.map(name => ({ name })) });
  checkPowers(registry("other", "hookie"), true);
  checkPowers(registry("other"), false);
  for (const names of [["hookie"], ["other"], ["hookie", "hookie", "other"], ["other", "another"]])
    assert.throws(() => checkPowers(registry(...names), true));
  assert.throws(() => checkPowers(registry("other", "hookie"), false));
});

test("Continue rejects transport drift, conversion warnings and unexpected headers", () => {
  const url = "https://app.hookie.ai/mcp";
  const row = { name: "Hookie", type: "streamable-http", url };
  const block = { name: "Hookie", version: "1.0.0", schema: "v1", mcpServers: [row] };
  const result = { name: "Hookie", jsonConfig: { url, type: "http" }, warnings: [] };
  checkContinue(block, result);
  assert.throws(() => checkContinue({ ...block, mcpServers: [row, row] }, result));
  assert.throws(() => checkContinue(block, { ...result, warnings: ["legacy"] }));
  for (const patch of [{ type: "sse" }, { url: "https://example.invalid" }, { headers: {} }])
    assert.throws(() => checkContinue(block, { ...result, jsonConfig: { ...result.jsonConfig, ...patch } }));
});

test("Devin preserves local scope, HTTP settings and disabled neighbors", async () => {
  const { checkDevin } = await import("../scripts/check-devin.mjs");
  const other = { url: "https://example.invalid/mcp", disabled: true };
  const { mcpServers: { hookie } } = JSON.parse(readFileSync(join(ROOT, "clients/remote-mcp.json")));
  const config = entry => ({ mcpServers: { other, hookie: entry } });
  const cli = { ...hookie, transport: "http" };
  checkDevin(config(hookie), "manual");
  checkDevin(config(cli), "cli");
  checkDevin(config({ ...cli, disabled: true }), "cli", true);
  checkDevin({ mcpServers: { other } }, "removed");
  assert.throws(() => checkDevin(config(cli), "removed"));
  assert.throws(() => checkDevin(config(hookie), "manual", true));
  assert.throws(() => checkDevin({ mcpServers: { hookie: cli } }, "cli"));
  for (const patch of [{ transport: "sse" }, { headers: {} }, { url: other.url }, { disabled: true }])
    assert.throws(() => checkDevin(config({ ...cli, ...patch }), "cli"));
});

test("Junie checks the published endpoint before substituting loopback", async () => {
  const { junieServers } = await import("../scripts/check-junie.mjs");
  const config = JSON.parse(readFileSync(join(ROOT, "clients/remote-mcp.json")));
  assert.deepEqual(junieServers(config, 3177), {
    other: { url: "http://127.0.0.1:3177/other" },
    hookie: { url: "http://127.0.0.1:3177/hookie" },
  });
  for (const patch of [{ url: "https://example.invalid" }, { headers: {} }, { command: "npm" }])
    assert.throws(() => junieServers({ mcpServers: { hookie: { ...config.mcpServers.hookie, ...patch } } }, 3177));
  assert.throws(() => junieServers({ mcpServers: { ...config.mcpServers, other: {} } }, 3177));
});

test("Junie requires discovery on the right servers and rejects tool calls", async () => {
  const { checkDiscovery } = await import("../scripts/check-junie.mjs");
  const other = ["initialize", "notifications/initialized", "tools/list"];
  checkDiscovery({ other, hookie: other }, true);
  checkDiscovery({ other, hookie: [] }, false);
  for (const hookie of [[], other.slice(0, 2), [...other].reverse(), [...other, "tools/call"]])
    assert.throws(() => checkDiscovery({ other, hookie }, true));
  assert.throws(() => checkDiscovery({ other, hookie: other }, false));
  assert.throws(() => checkDiscovery({ other: [], hookie: [] }, false));
  assert.throws(() => checkDiscovery({ other, hookie: [], unexpected: true }, false));
});
