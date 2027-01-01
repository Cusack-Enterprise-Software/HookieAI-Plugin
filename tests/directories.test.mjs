import test from "node:test";
import assert from "node:assert/strict";
import { checkDirectories } from "../scripts/check-directories.mjs";

const endpoint = "https://app.hookie.ai/mcp";
const name = "io.github.bcusack1996/hookie";
const canonical = "https://glama.ai/mcp/connectors/" + name;
const card = { name: "Hookie", id: endpoint, url: endpoint, authType: "oauth" };
const page = (...cards) => '<link href="' + canonical + '" rel="canonical"/>' +
  cards.map(value => '<a href="/mcp/inspector?servers=' + encodeURIComponent(JSON.stringify([value])) + '">').join("");
const registry = (...servers) => Response.json({ metadata: { total: servers.length },
  servers: servers.map(server => ({ server })) });
const search = (...servers) => Response.json({ jsonrpc: "2.0", id: 1, result: {
  structuredContent: { page: 1, hasMore: false, servers },
} });
const sitemap = path => '<urlset><url><loc>https://smithery.ai/servers/' + path + '</loc></url></urlset>';

async function run(overrides = {}) {
  const calls = [];
  const report = await checkDirectories(async (url, options) => {
    calls.push([url, options]);
    const host = new URL(url).hostname;
    return (overrides[host] || {
      "glama.ai": () => new Response(page({ name: "other" }, card)),
      "api.mcp.github.com": () => registry(),
      "www.smithery.ai": () => new Response(sitemap("unrelated")),
      "www.pulsemcp.com": () => search(),
    }[host])();
  });
  return { report, calls, states: report.entries.map(row => row.status) };
}

test("directory checks use fixed public reads and a single read-only search", async () => {
  const { states, calls } = await run();
  assert.deepEqual(states, ["verified", "no match", "no match", "no match"]);
  assert.deepEqual(calls.map(([url]) => url), [canonical,
    "https://api.mcp.github.com/v0.1/servers?search=hookie&limit=100",
    "https://www.smithery.ai/sitemap.xml", "https://www.pulsemcp.com/mcp"]);
  for (const [url, options] of calls) {
    assert.equal(options.credentials, "omit");
    assert.equal(options.redirect, "error");
    assert.ok(options.signal);
    if (url === "https://www.pulsemcp.com/mcp") {
      assert.equal(options.method, "POST");
      assert.deepEqual(JSON.parse(options.body), { jsonrpc: "2.0", id: 1, method: "tools/call",
        params: { name: "search_servers", arguments: { query: "hookie" } } });
      assert.deepEqual(Object.keys(options.headers).sort(), ["Accept", "Content-Type"]);
    } else {
      assert.equal(options.method, "GET");
      assert.equal(options.headers, undefined);
    }
  }
});

test("lookalike names require review and cannot supply a verified URL", async () => {
  const remotes = [{ type: "streamable-http", url: endpoint }];
  const { states, report } = await run({
    "api.mcp.github.com": () => registry({ name: name + "-clone", remotes }),
    "www.smithery.ai": () => new Response(sitemap("person/Hookie")),
    "www.pulsemcp.com": () => search({ slug: "hookie", name: "publisher text" }),
  });
  assert.deepEqual(states, ["verified", "review", "review", "review"]);
  assert(!JSON.stringify(report).includes("publisher text"));
  const check = async remotes => (await run({ "api.mcp.github.com": () => registry({ name, remotes }) })).states[1];
  assert.equal(await check(remotes), "verified");
  for (const changed of [[], [...remotes, ...remotes], [{ url: endpoint, type: "sse" }],
    [{ url: endpoint + "-other", type: "streamable-http" }]]) assert.equal(await check(changed), "mismatch");
});

test("a changed, missing or inconsistent Glama connector is flagged", async () => {
  const check = async response => (await run({ "glama.ai": () => response })).states[0];
  for (const patch of [{ id: "other" }, { authType: "none" }, { url: endpoint + "-other" }])
    assert.equal(await check(new Response(page(card, { ...card, ...patch }))), "mismatch");
  assert.equal(await check(new Response(null, { status: 404 })), "mismatch");
  assert.equal(await check(new Response(page(card).replace(canonical, canonical + "-other"))), "blocked");
});

test("blocked requests, partial sitemaps, large responses and malformed data never count as misses", async () => {
  const { states, report } = await run({
    "glama.ai": () => { throw Error("private body"); },
    "api.mcp.github.com": () => new Response("private body", { status: 429 }),
    "www.smithery.ai": () => new Response(sitemap("unrelated").replace("</urlset>", "")),
    "www.pulsemcp.com": () => Response.json({ jsonrpc: "2.0", id: 1, error: { message: "private body" } }),
  });
  assert.deepEqual(states, Array(4).fill("blocked"));
  assert(!JSON.stringify(report).includes("private body"));
  assert.equal((await run({ "glama.ai": () => new Response(page(card) + "x".repeat(2097152)) })).states[0], "blocked");
});
