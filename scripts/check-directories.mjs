import { appendFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { MCP_URL } from "./build-packages.mjs";

const namespace = "io.github.bcusack1996/hookie";
const glama = "https://glama.ai/mcp/connectors/" + namespace;
const found = count => ({ status: count ? "review" : "no match", count });

function connector(html) {
  if (!html.includes('href="' + glama + '" rel="canonical"')) return { status: "blocked" };
  const servers = [...html.matchAll(/href="\/mcp\/inspector\?servers=([^"]+)"/g)]
    .flatMap(match => JSON.parse(decodeURIComponent(match[1])))
    .filter(server => server?.name === "Hookie");
  if (!servers.length) return { status: "blocked" };
  const valid = servers.every(s => s.authType === "oauth" && s.url === MCP_URL && s.id === MCP_URL);
  return { status: valid ? "verified" : "mismatch" };
}

function github(text) {
  const { servers, metadata } = JSON.parse(text);
  if (!Array.isArray(servers) || !servers.every(row => typeof row?.server?.name === "string") ||
      !Number.isSafeInteger(metadata?.total) || metadata.total < servers.length ||
      (!servers.length && metadata.total)) return { status: "blocked" };
  const matches = servers.filter(row => row.server.name === namespace);
  if (!matches.length) return found(servers.length);
  const valid = matches.every(({ server }) => server.remotes?.length === 1 &&
    server.remotes[0].type === "streamable-http" && server.remotes[0].url === MCP_URL);
  return { status: valid ? "verified" : "mismatch", count: matches.length };
}

function smithery(text) {
  const pages = [...text.matchAll(/<loc>https:\/\/smithery\.ai\/servers\/([^<]+)<\/loc>/g)];
  if (!text.includes("</urlset>") || !pages.length) return { status: "blocked" };
  return found(pages.filter(([, path]) => /hookie/i.test(decodeURIComponent(path))).length);
}

function pulse(text) {
  const message = JSON.parse(text);
  const data = message?.result?.structuredContent;
  if (message?.jsonrpc !== "2.0" || message.id !== 1 || message.error || message.result?.isError ||
      data?.page !== 1 || typeof data.hasMore !== "boolean" || !Array.isArray(data.servers) ||
      !data.servers.every(s => typeof s?.slug === "string" && typeof s.name === "string") ||
      (!data.servers.length && data.hasMore)) return { status: "blocked" };
  return found(data.servers.length);
}

async function observe(request, name, url, analyze, body) {
  try {
    const options = { method: "GET", credentials: "omit", redirect: "error", signal: AbortSignal.timeout(15000) };
    if (body) Object.assign(options, { method: "POST", body: JSON.stringify(body),
      headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" } });
    const response = await request(url, options);
    const http = response.status;
    if (!response.ok) return { name, http, status: url === glama && http === 404 ? "mismatch" : "blocked" };
    const chunks = [];
    let length = 0;
    for await (const chunk of response.body) {
      length += chunk.byteLength;
      if (length > 2 * 1024 * 1024) return { name, http, status: "blocked" };
      chunks.push(chunk);
    }
    return { name, http, ...analyze(Buffer.concat(chunks).toString("utf8")) };
  } catch {
    return { name, status: "blocked" };
  }
}

export async function checkDirectories(request = fetch) {
  const entries = await Promise.all([
    observe(request, "Glama connector", glama, connector),
    observe(request, "GitHub MCP Registry", "https://api.mcp.github.com/v0.1/servers?search=hookie&limit=100", github),
    observe(request, "Smithery server sitemap", "https://www.smithery.ai/sitemap.xml", smithery),
    observe(request, "PulseMCP search", "https://www.pulsemcp.com/mcp", pulse, {
      jsonrpc: "2.0", id: 1, method: "tools/call",
      params: { name: "search_servers", arguments: { query: "hookie" } },
    }),
  ]);
  return { checkedAt: new Date().toISOString(), entries };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const report = await checkDirectories();
  if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(report, null, 2) + "\n");
  const rows = report.entries.map(row => "- " + row.name + " · " + row.status +
    (row.count == null ? "" : " (" + row.count + ")"));
  const output = ["## Public MCP directories", "", ...rows, "",
    "Review candidate matches before submitting. Search results and sitemap entries do not prove publisher ownership or approval.", ""].join("\n");
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, output);
  console.log(output);
  if (report.entries.some(row => row.status === "mismatch")) process.exitCode = 1;
  else if (report.entries.some(row => row.status === "blocked")) process.exitCode = 2;
}
