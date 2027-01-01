import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { MCP_URL } from "./build-packages.mjs";
import { version } from "./portable.mjs";
import { verifyAsset } from "./release-asset.mjs";
import { archives } from "./release-zips.mjs";

export function checkContinue(block, converted) {
  assert.deepEqual(block, {
    name: "Hookie", version: "1.0.0", schema: "v1",
    mcpServers: [{ name: "Hookie", type: "streamable-http", url: MCP_URL }],
  });
  assert.deepEqual(JSON.parse(JSON.stringify(converted)), {
    name: "Hookie", warnings: [], jsonConfig: { type: "http", url: MCP_URL },
  });
}

export function checkPowers(registry, installed) {
  assert.deepEqual(registry.installedPowers.map(p => p.name).sort(), installed ? ["hookie", "other"] : ["other"]);
}

async function check(prefix, dir, published) {
  const home = join(prefix, "profile");
  assert.equal(process.env.HOME, home);
  mkdirSync(home);
  const tag = published ?? "v" + version();
  assert.match(tag, /^v\d+\.\d+\.\d+$/);
  const sums = readFileSync(join(dir, "SHA256SUMS"), "utf8");
  const asset = file => {
    const bytes = readFileSync(join(dir, file));
    verifyAsset(file, sums, bytes);
    return bytes;
  };
  const yaml = asset("continue-mcp.yaml").toString("utf8");
  const lib = await import(pathToFileURL(join(prefix, "node_modules/@continuedev/config-yaml/dist/index.js")));
  const parser = await import(pathToFileURL(join(prefix, "node_modules/yaml/dist/index.js")));
  const block = lib.parseBlock(yaml);
  assert.deepEqual(parser.parse(yaml), block);
  const client = lib.parseAssistantUnrolled(yaml);
  assert.deepEqual(client, block);
  checkContinue(block, lib.convertYamlMcpConfigToJsonMcpConfig(client.mcpServers[0]));
  console.log("Continue " + tag + " loaded one Streamable HTTP server with no warnings or credentials.");

  const zip = asset("hookie-kiro-" + tag.slice(1) + ".zip");
  const revision = published ? "refs/tags/" + tag + "^{commit}" : "HEAD";
  assert.ok(zip.equals(archives(revision)("kiro")), "Kiro ZIP differs from its Git source");
  const run = (command, ...args) => execFileSync(command, args, {
    cwd: home, encoding: "utf8", timeout: 60000, stdio: ["ignore", "pipe", "pipe"],
  }).trim();
  const kiro = (...args) => run(join(prefix, "kiro-cli"), ...args);
  assert.equal(kiro("--version"), "kiro-cli 3.14.0");
  const powers = join(home, ".kiro/powers");
  const installed = name => join(powers, "installed", name);
  const registry = () => JSON.parse(readFileSync(join(powers, "installed.json")));
  const other = join(home, "other");
  mkdirSync(other);
  writeFileSync(join(other, "plugin.json"), JSON.stringify({ name: "other", version: "1.0.0", description: "Fixture" }));
  kiro("powers", "install", other);
  checkPowers(registry(), false);
  writeFileSync(join(home, "power.zip"), zip);
  run("unzip", "-q", "power.zip");
  const folder = join(home, "hookie");
  kiro("powers", "install", folder);
  checkPowers(registry(), true);
  run("diff", "-rq", "--no-dereference", folder, installed("hookie"));
  kiro("powers", "uninstall", "hookie");
  checkPowers(registry(), false);
  assert.equal(existsSync(installed("hookie")), false);
  run("diff", "-rq", "--no-dereference", other, installed("other"));
  console.log("Kiro CLI 3.14.0 installed the exact " + tag + " Power and removed it without touching the other Power.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  assert([4, 5].includes(process.argv.length), "Use bash scripts/check-kiro-continue.sh BUNDLE [TAG]");
  await check(...process.argv.slice(2));
}
