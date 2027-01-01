import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { MCP_URL } from "./build-packages.mjs";
import { verifyAsset } from "./release-asset.mjs";

export function junieServers(config, port) {
  assert.deepEqual(config, { mcpServers: { hookie: { url: MCP_URL } } });
  const base = "http://127.0.0.1:" + port;
  return {
    other: { url: base + "/other" },
    hookie: { ...config.mcpServers.hookie, url: base + "/hookie" },
  };
}

export function checkDiscovery(events, installed) {
  const discovery = ["initialize", "notifications/initialized", "tools/list"];
  assert.deepEqual(events, { other: discovery, hookie: installed ? discovery : [] });
}

async function check(prefix, dir) {
  const home = join(prefix, "profile");
  assert.equal(process.env.HOME, home);
  assert(process.env.JAVA_TOOL_OPTIONS?.startsWith("-Duser.home=" + home + " "));
  const file = "remote-mcp.json";
  const bytes = readFileSync(join(dir, file));
  verifyAsset(file, readFileSync(join(dir, "SHA256SUMS"), "utf8"), bytes);
  const project = join(prefix, "project");
  const folder = join(home, ".junie/mcp");
  const settings = join(folder, "mcp.json");
  mkdirSync(project);
  mkdirSync(folder, { recursive: true });
  let events;
  const server = createServer(async (req, res) => {
    const reply = (code, data) => {
      res.writeHead(code, { "Content-Type": "application/json" });
      res.end(JSON.stringify(data));
    };
    if (req.method === "GET" && req.url === "/v1/model/info") return reply(200, { data: [] });
    if (!["/hookie", "/other"].includes(req.url)) {
      events.unexpected = true;
      return reply(404);
    }
    if (req.method !== "POST") return reply(405);
    let text = "";
    for await (const chunk of req) text += chunk;
    const { method, params, id } = JSON.parse(text);
    events[req.url.slice(1)].push(method);
    const result = value => reply(200, { jsonrpc: "2.0", id, result: value });
    if (method === "initialize") {
      assert.deepEqual(params.clientInfo, { name: "junie-client", version: "26.12.2" });
      return result({ protocolVersion: params.protocolVersion, capabilities: { tools: {} },
        serverInfo: { name: "fixture", version: "1" } });
    }
    if (method === "notifications/initialized") return reply(202);
    if (method === "tools/list") return result({ tools: [] });
    reply(400);
  });
  server.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const port = server.address().port;
    const mcpServers = junieServers(JSON.parse(bytes), port);
    for (const installed of [true, false]) {
      if (!installed) delete mcpServers.hookie;
      events = { hookie: [], other: [] };
      writeFileSync(settings, JSON.stringify({ mcpServers }));
      await promisify(execFile)(join(prefix, "junie-app/bin/junie"), [
        "--share-anonymous-statistics=false", "--skip-update-check", "--provider=litellm",
        "--litellm-url=http://127.0.0.1:" + port, "--model=gpt-5.4", "--max-steps=1",
        "--task=Return nothing.",
      ], { cwd: project, timeout: 30000 });
      checkDiscovery(events, installed);
      assert.deepEqual(JSON.parse(readFileSync(settings)), { mcpServers });
    }
    console.log("Junie CLI 4327.12 verified local MCP discovery before and after removing Hookie.");
  } finally {
    server.close();
    server.closeAllConnections();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  assert.equal(process.argv.length, 4, "Use bash scripts/check-junie.sh BUNDLE");
  await check(...process.argv.slice(2));
}
