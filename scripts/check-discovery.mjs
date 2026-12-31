import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { MCP_URL } from "./build-packages.mjs";

const auth = JSON.parse(readFileSync(new URL("../packages/codex/mcp.json", import.meta.url))).mcpServers.hookie.extensions["com.openai"].auth;
const issuer = new URL(auth.authorizationUrl).origin;
const origin = new URL(MCP_URL).origin;

async function get(url, request = fetch, method = "GET") {
  const res = await request(url, {
    method, credentials: "omit", signal: AbortSignal.timeout(20000), redirect: "error",
  });
  assert.equal(res.status, 200, url + " returned " + res.status);
  return method === "HEAD" ? res.headers : res.json();
}

export async function checkReview(request = fetch) {
  const headers = await get(origin + "/.well-known/openai-apps-challenge", request, "HEAD");
  assert.ok(/^text\/plain(?:;|$)/i.test(headers.get("content-type") ?? ""), "Expected plain text for domain verification");
  assert.ok(/(?:^|,)\s*no-store\s*(?:,|$)/i.test(headers.get("cache-control") ?? ""), "Domain verification must not be cached");
  const oidc = await get(issuer + "/.well-known/openid-configuration", request);
  assert.equal(oidc.issuer, issuer);
  assert.equal(oidc.authorization_endpoint, auth.authorizationUrl);
  assert.equal(oidc.token_endpoint, auth.tokenUrl);
  assert.equal(oidc.userinfo_endpoint, issuer + "/oauth2/userinfo");
  for (const scope of ["openid", "email"])
    assert.ok(Array.isArray(oidc.scopes_supported) && oidc.scopes_supported.includes(scope), "Missing scope " + scope);
}

async function checkDiscovery() {
  const id = "io.github.bcusack1996/hookie";
  const entry = await get("https://registry.modelcontextprotocol.io/v0.1/servers/" + encodeURIComponent(id) + "/versions/latest");
  assert.equal(entry.server.name, id);
  assert.equal(entry._meta["io.modelcontextprotocol.registry/official"].status, "active");
  assert.ok(entry.server.remotes.some(r => r.type === "streamable-http" && r.url === MCP_URL));
  const resource = await get(origin + "/.well-known/oauth-protected-resource/mcp");
  assert.equal(resource.resource, MCP_URL);
  assert.ok(resource.authorization_servers.includes(issuer));
  const metadata = await get(issuer + "/.well-known/oauth-authorization-server");
  assert.equal(metadata.issuer, issuer);
  assert.ok(metadata.code_challenge_methods_supported.includes("S256"));
  for (const name of ["authorization", "registration", "token"])
    assert.equal(metadata[name + "_endpoint"], auth[name + "Url"]);
  console.log("Verified MCP Registry", entry.server.version, MCP_URL, "and OAuth discovery");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === "--review") {
    await checkReview();
    console.log("Verified domain route headers and OpenID discovery. Portal token matching and sign-in remain separate.");
  } else await checkDiscovery();
}
