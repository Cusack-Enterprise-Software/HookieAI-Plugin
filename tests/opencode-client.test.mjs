import { test } from "node:test";
import assert from "node:assert/strict";
import { verifyRegistration, verifyPlugin } from "../scripts/check-opencode-client.mjs";
import hookie from "../packages/opencode/index.js";
import { SKILLS } from "../scripts/portable.mjs";

test("OpenCode 1 must register the exact package in the local plugin list once", () => {
  const wanted = "@hookieai/opencode@0.6.1";
  verifyRegistration({ plugin: [wanted] }, wanted);
  for (const value of [
    { plugins: [wanted] }, {}, { plugin: [wanted, wanted] },
    { plugin: ["@hookieai/opencode"] }, { plugin: [wanted + "-other"] },
  ]) assert.throws(() => verifyRegistration(value, wanted));
});

test("OpenCode 1 requires every command and the exact remote without changing personal settings", async () => {
  await verifyPlugin(hookie, SKILLS);
  const broken = (change) => async () => {
    const hooks = await hookie();
    return { async config(config) { await hooks.config(config); change(config); } };
  };
  for (const change of [
    c => { delete c.command["hookie-setup"]; },
    c => { c.mcp.hookie.url = "https://example.invalid"; },
    c => { c.mcp.hookie.headers = { "x-extra": "fixture" }; },
    c => { c.command["hookie-setup"].template = "replaced $ARGUMENTS"; },
  ]) await assert.rejects(verifyPlugin(broken(change), SKILLS));
});
