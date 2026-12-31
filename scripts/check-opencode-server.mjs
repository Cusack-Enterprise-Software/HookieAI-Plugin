import assert from "node:assert/strict";
import { spawn } from "node:child_process";

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as pause } from "node:timers/promises";

export function verifyServer({ plugins, skills, servers }, source, directory, names) {
  const found = plugins.filter(p => p.id === "hookie");
  assert.equal(found.length, 1, "Expected one Hookie server plugin");
  assert.equal(found[0].state.status, "active");
  assert.equal(found[0].features.server, true);
  assert.deepEqual(found[0].source, source);
  const hookie = servers.filter(s => s.name === "hookie");
  assert.equal(hookie.length, 1);
  assert.equal(hookie[0].status.status, "disabled", "OpenCode must respect disabled MCP access");
  for (const name of names) {
    const matches = skills.filter(s => s.id === name);
    assert.equal(matches.length, 1, "Missing or repeated skill " + name);
    const skill = matches[0];
    const path = join(directory, "skills", name, "SKILL.md");
    assert.equal(skill.path, path);
    assert.equal(skill.name, name);
    assert(skill.description?.trim().length > 0);
    const body = readFileSync(path, "utf8").match(/^---\r?\n[\s\S]*?\r?\n---\r?\n([\s\S]*)$/)?.[1].trimStart();
    assert(body && skill.content === body, "Loaded skill content differs for " + name);
  }
}

async function inventory(project, env) {
  const child = spawn("opencode", ["serve", "--hostname", "127.0.0.1", "--port", "0"], {
    env, cwd: project, stdio: ["ignore", "pipe", "ignore"],
  });
  const closed = new Promise(resolve => child.once("close", resolve));
  let failed = false;
  child.once("error", () => { failed = true; });
  // The CLI prints an ephemeral password at startup. Never forward its output to a log.
  let startup = "";
  child.stdout.on("data", bytes => { if (startup.length < 4096) startup += bytes; });
  try {
    const deadline = Date.now() + 60000;
    while (Date.now() < deadline && !/server password \S+\n/.test(startup)) {
      assert(!failed && child.exitCode === null && !child.signalCode, "OpenCode exited during startup");
      await pause(100);
    }
    const origin = startup.match(/^server listening on (http:\/\/127\.0\.0\.1:\d+)$/m)?.[1];
    const password = startup.match(/^server password (\S+)$/m)?.[1];
    assert(origin && password, "Missing private OpenCode server connection");
    const authorization = "Basic " + Buffer.from("opencode:" + password).toString("base64");
    const list = async name => {
      const response = await fetch(origin + "/api/" + name, {
        headers: { authorization }, redirect: "error", signal: AbortSignal.timeout(15000),
      });
      assert(response.ok, "OpenCode " + name + " returned " + response.status);
      const { location, data } = await response.json();
      assert.equal(location.directory, project);
      assert(Array.isArray(data));
      return data;
    };
    while (Date.now() < deadline) {
      const plugins = await list("plugin");
      const plugin = plugins.find(p => p.id === "hookie");
      if (plugin?.state?.status === "active") {
        const skills = await list("skill");
        const servers = await list("mcp");
        if (skills.some(s => s.id === "hookie-setup") && servers.some(s => s.name === "hookie")) {
          return { plugins, skills, servers };
        }
      }
      await pause(400);
    }
    throw Error("OpenCode did not activate Hookie and load its skills");
  } finally {
    child.kill("SIGTERM");
    const timer = setTimeout(() => child.kill("SIGKILL"), 4000);
    try { await closed; } finally { clearTimeout(timer); }
  }
}

export async function checkServer({ project, env, run, packed, release, published, names, compareTree }) {
  assert.equal(run("opencode", ["--version"]), "opencode v2.7.0");
  const spec = "@hookieai/opencode@" + release;
  const settings = join(env.XDG_CONFIG_HOME, "opencode");
  const config = join(settings, "opencode.json");
  const mcp = { servers: { hookie: { type: "remote", url: "https://app.hookie.ai/mcp", disabled: true } } };
  const verify = plugins => assert.deepEqual(JSON.parse(readFileSync(config, "utf8")), { plugins, mcp });
  mkdirSync(settings, { recursive: true });
  writeFileSync(config, JSON.stringify({ plugins: published ? [] : [packed], mcp }));
  if (published) run("opencode", ["plugin", "add", spec]);
  verify([published ? spec : packed]);
  const snapshot = await inventory(project, env);
  let directory = packed;
  if (published) {
    const cache = join(env.XDG_CACHE_HOME, "opencode/npm", spec);
    const path = snapshot.skills.find(s => s.id === "hookie-setup").path;
    assert(path.startsWith(cache + "/"));
    const revision = path.slice(cache.length + 1).split("/")[0];
    assert(/^\d+$/.test(revision), "Unexpected OpenCode package cache directory");
    directory = join(cache, revision, "node_modules/@hookieai/opencode");
    compareTree(packed, directory);
  }
  const source = published
    ? { type: "package", target: spec, version: release }
    : { type: "local", path: packed };
  verifyServer(snapshot, source, directory, names);
  if (published) {
    run("opencode", ["plugin", "remove", spec]);
    verify([]);
  }
  console.log("OpenCode 2.7.0 activated " + spec + " (" +
    (published ? "npm, matched GitHub release and removed" : "local npm pack") + "). Verified " +
    names.length + " skills and disabled MCP access.");
}
