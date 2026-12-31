import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { checkReview } from "../scripts/check-discovery.mjs";

const auth = JSON.parse(readFileSync(new URL("../packages/codex/mcp.json", import.meta.url))).mcpServers.hookie.extensions["com.openai"].auth;
const issuer = new URL(auth.authorizationUrl).origin;
const challenge = "https://app.hookie.ai/.well-known/openai-apps-challenge";
const headers = { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" };
const oidc = {
  issuer, authorization_endpoint: auth.authorizationUrl, token_endpoint: auth.tokenUrl,
  userinfo_endpoint: issuer + "/oauth2/userinfo", scopes_supported: ["openid", "profile", "email"],
};

test("review check only reads challenge headers and public OIDC metadata", async () => {
  const calls = [];
  await checkReview(async (url, { method, credentials, redirect }) => {
    calls.push([url, method, credentials, redirect]);
    return url === challenge ? { status: 200, headers: new Headers(headers) } : Response.json(oidc);
  });
  assert.deepEqual(calls, [
    [challenge, "HEAD", "omit", "error"],
    [issuer + "/.well-known/openid-configuration", "GET", "omit", "error"],
  ]);
});

test("review rejects a missing or cached route and unexpected identity metadata", async () => {
  for (const response of [
    { status: 404, headers }, { status: 302, headers },
    { headers: { ...headers, "content-type": "text/html" } },
    { headers: { ...headers, "cache-control": "public" } },
  ]) {
    await assert.rejects(checkReview(async () => new Response(null, response)), /returned|plain text|cached/);
  }
  for (const patch of [
    { issuer: "https://other.invalid" }, { token_endpoint: "http://other.invalid/token" },
    { userinfo_endpoint: "https://other.invalid/userinfo" }, { authorization_endpoint: null },
    { scopes_supported: ["openid"] }, { scopes_supported: ["email"] }, { scopes_supported: "openid email" },
  ]) {
    await assert.rejects(checkReview(async url => url === challenge
      ? new Response(null, { headers }) : Response.json({ ...oidc, ...patch })));
  }
});
