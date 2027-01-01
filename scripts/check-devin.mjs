import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { MCP_URL } from "./build-packages.mjs";
import { verifyAsset } from "./release-asset.mjs";

const other = { url: "https://example.invalid/mcp", disabled: true };

export function checkDevin(config, mode, disabled = false) {
  const mcpServers = { other };
  if (mode !== "removed") {
    mcpServers.hookie = { url: MCP_URL };
    if (mode === "cli") mcpServers.hookie.transport = "http";
    if (disabled) mcpServers.hookie.disabled = true;
  }
  assert.deepEqual(config, { mcpServers });
}

function check(prefix, dir) {
  const home = join(prefix, "profile");
  assert.equal(process.env.HOME, home);
  const file = "remote-mcp.json";
  const bytes = readFileSync(join(dir, file));
  verifyAsset(file, readFileSync(join(dir, "SHA256SUMS"), "utf8"), bytes);
  const snippet = JSON.parse(bytes);
  assert.deepEqual(snippet, { mcpServers: { hookie: { url: MCP_URL } } });
  const project = join(home, "project");
  const local = join(project, ".devin/mcp_config.local.json");
  mkdirSync(home);
  mkdirSync(project);
  const run = (exe, ...args) => execFileSync(exe, args, {
    cwd: project, encoding: "utf8", timeout: 30000, stdio: ["ignore", "pipe", "pipe"],
  }).trim();
  run("git", "init", "--quiet");
  const devin = (...args) => run(join(prefix, "devin"), ...args);
  assert.match(devin("--version"), /^devin 3000\.18\.13 \(ff4183aacc5a\)$/);
  mkdirSync(join(project, ".devin"));
  writeFileSync(local, JSON.stringify({ mcpServers: { other, ...snippet.mcpServers } }));
  const verify = (mode, disabled) => {
    checkDevin(JSON.parse(readFileSync(local)), mode, disabled);
    assert(!existsSync(join(project, ".devin/mcp_config.json")));
    assert(!existsSync(join(home, ".config/devin/mcp_config.json")));
  };
  for (const mode of ["manual", "cli"]) {
    if (mode === "cli") devin("mcp", "add", "hookie", "--url", snippet.mcpServers.hookie.url);
    verify(mode);
    devin("mcp", "disable", "hookie");
    verify(mode, true);
    devin("mcp", "enable", "hookie");
    verify(mode);
    devin("mcp", "remove", "hookie");
    verify("removed");
  }
  console.log("Devin CLI 3000.18.13 verified both local setup paths and preserved the unrelated server.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  assert.equal(process.argv.length, 4, "Use bash scripts/check-devin.sh BUNDLE");
  check(...process.argv.slice(2));
}
