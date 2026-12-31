import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { MCP_URL } from "./build-packages.mjs";
import { verifyAsset } from "./release-asset.mjs";

const transport = { type: "streamableHttp", url: MCP_URL };
const other = { disabled: true, transport: { ...transport, url: "https://example.invalid/mcp" } };
const server = { ...transport, disabled: false, autoApprove: [] };

export function checkCline(raw, resolved, source) {
  assert.ok(["snippet", "cli", "removed"].includes(source));
  const expected = hookie => ({ mcpServers: hookie ? { other, hookie } : { other } });
  const installed = source === "cli" ? { transport } : undefined;
  assert.deepEqual(raw, expected(source === "snippet" ? server : installed));
  assert.deepEqual(JSON.parse(JSON.stringify(resolved)), expected(source === "snippet" ? { transport, disabled: false } : installed));
}

async function validate(prefix, dir) {
  const home = join(prefix, "profile");
  assert.equal(process.env.HOME, home);
  mkdirSync(home);
  const asset = "cline-mcp.json";
  const bytes = readFileSync(join(dir, asset));
  verifyAsset(asset, readFileSync(join(dir, "SHA256SUMS"), "utf8"), bytes);
  const snippet = JSON.parse(bytes);
  assert.deepEqual(snippet, { mcpServers: { hookie: server } });
  const core = await import(pathToFileURL(join(prefix, "node_modules/@cline/core/dist/index.js")));
  const file = join(home, ".cline/data/settings/cline_mcp_settings.json");
  assert.equal(core.resolveDefaultMcpSettingsPath(), file);
  const run = (...args) => {
    const result = spawnSync("cline", args, { cwd: home, encoding: "utf8", timeout: 30000 });
    if (result.error) throw result.error;
    assert.equal(result.status, 0, "Cline failed to update the isolated profile");
    return result.stdout.trim();
  };
  assert.equal(run("--version"), "3.0.77");
  const check = source => checkCline(JSON.parse(readFileSync(file)), core.loadMcpSettingsFile(), source);
  const remove = () => {
    assert.deepEqual(JSON.parse(run("mcp", "remove", "hookie", "--json")), { name: "hookie", status: "uninstalled" });
    check("removed");
  };
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify({ mcpServers: { other, ...snippet.mcpServers } }));
  check("snippet");
  remove();
  const added = run("mcp", "add", "hookie", MCP_URL, "--transport", "streamableHttp", "--yes", "--json");
  assert.deepEqual(JSON.parse(added), { name: "hookie", status: "installed", transport, warnings: [] });
  check("cli");
  remove();
  console.log("Cline 3.0.77 resolved both installation paths and preserved a disabled server on removal. No sign-in tested.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  assert.equal(process.argv.length, 4, "Use bash scripts/check-cline.sh BUNDLE");
  await validate(process.argv[2], process.argv[3]);
}
