import { join } from "node:path";
import { readSkills } from "../packages/opencode/lib.js";
import { verifyServer } from "../scripts/check-opencode-server.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { verifyRegistration, verifyPlugin } from "../scripts/check-opencode-client.mjs";
import hookie from "../packages/opencode/index.js";
import { ROOT, SKILLS } from "../scripts/portable.mjs";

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
test("OpenCode 2 only accepts the active server and the requested skill files", () => {
  const directory = join(ROOT, "packages/opencode");
  const source = { type: "package", target: "@hookieai/opencode@0.6.1", version: "0.6.1" };
  const good = {
    plugins: [{ id: "hookie", source, state: { status: "active" }, features: { server: true } }],
    skills: readSkills(),
    servers: [{ name: "hookie", status: { status: "disabled" } }],
  };
  verifyServer(good, source, directory, SKILLS);
  for (const change of [
    s => { s.plugins[0].state.status = "failed"; },
    s => { s.plugins[0].features.server = false; },
    s => { s.plugins[0].source.version = "0.1.0"; },
    s => { s.skills[0].path = "/another-profile/SKILL.md"; },
    s => { s.skills[0].content += "changed"; },
    s => { s.skills.pop(); },
    s => { s.skills.push(s.skills[0]); },
    s => { s.servers[0].status.status = "connected"; },
  ]) {
    const snapshot = structuredClone(good);
    change(snapshot);
    assert.throws(() => verifyServer(snapshot, source, directory, SKILLS));
  }
});
