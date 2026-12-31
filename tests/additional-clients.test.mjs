import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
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
