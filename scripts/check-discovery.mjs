// Only fetch public metadata. No dynamic client registration or authenticated operations.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MCP_URL } from "./build-packages.mjs";
async function get(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(20000), redirect: "error" });
  assert.ok(res.ok, url + " returned " + res.status);
  return res.json();
}
const id = "io.github.bcusack1996/hookie";
const entry = await get("https://registry.modelcontextprotocol.io/v0.1/servers/" + encodeURIComponent(id) + "/versions/latest");
assert.equal(entry.server.name, id);
assert.equal(entry._meta["io.modelcontextprotocol.registry/official"].status, "active");
assert.ok(entry.server.remotes.some(r => r.type === "streamable-http" && r.url === MCP_URL));
const resource = await get("https://app.hookie.ai/.well-known/oauth-protected-resource/mcp");
assert.equal(resource.resource, MCP_URL);
const auth = JSON.parse(readFileSync(new URL("../packages/codex/mcp.json", import.meta.url))).mcpServers.hookie.extensions["com.openai"].auth;
const issuer = new URL(auth.authorizationUrl).origin;
assert.ok(resource.authorization_servers.includes(issuer));
const metadata = await get(issuer + "/.well-known/oauth-authorization-server");
assert.ok(metadata.code_challenge_methods_supported.includes("S256"));
for (const name of ["authorization", "registration", "token"])
  assert.equal(metadata[name + "_endpoint"], auth[name + "Url"]);
console.log("Verified MCP Registry", entry.server.version, MCP_URL, "and OAuth discovery");
