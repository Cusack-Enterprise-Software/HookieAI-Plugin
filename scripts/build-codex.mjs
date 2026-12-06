#!/usr/bin/env node
// Builds the Codex (OpenAI) plugin package from this repository, for upload in
// the OpenAI plugin submission portal:
//
//   node scripts/build-codex.mjs            -> dist/codex/hookie/ and dist/hookie-codex-<version>.zip
//
// The Claude plugin is submitted from this repository as it is. Codex's public
// directory takes skills only (no lifecycle hooks, no commands, no userConfig,
// no MCP configuration: the remote MCP server is attached in the portal), so:
//   the portable skill set from scripts/portable.mjs, plus the Codex manifest and icons.
// No dependencies; the ZIP is written with the system `zip`.

import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { ROOT, version as pluginVersion, writeDocs, writeSkills } from "./portable.mjs";

export { REWRITES, FORBIDDEN } from "./portable.mjs";

export function build({ out = join(ROOT, "dist"), zip = true } = {}) {
  const version = pluginVersion();
  const pkg = join(out, "codex", "hookie");
  rmSync(join(out, "codex"), { recursive: true, force: true });
  mkdirSync(join(pkg, ".codex-plugin"), { recursive: true });

  // Manifest, at the version the Claude plugin carries.
  const manifest = readFileSync(join(ROOT, "codex", "plugin.json"), "utf8").replace("{{VERSION}}", version);
  JSON.parse(manifest);
  writeFileSync(join(pkg, ".codex-plugin", "plugin.json"), manifest);

  // Icons: the same square artwork as the Claude listing.
  mkdirSync(join(pkg, "assets"));
  cpSync(join(ROOT, ".claude-plugin", "icon.png"), join(pkg, "assets", "logo.png"));
  cpSync(join(ROOT, ".claude-plugin", "icon.png"), join(pkg, "assets", "composer-icon.png"));

  writeSkills(pkg);

  // README and license travel with the package.
  writeDocs(pkg, "Hookie for Codex");

  let zipPath = null;
  if (zip) {
    zipPath = join(out, `hookie-codex-${version}.zip`);
    rmSync(zipPath, { force: true });
    // One top-level plugin folder, nothing beside it; -X drops extra file attributes.
    execFileSync("zip", ["-qrX", zipPath, "hookie"], { cwd: join(out, "codex") });
  }
  return { pkg, zip: zipPath, version };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = build();
  process.stdout.write(`Codex package ${r.version}: ${relative(ROOT, r.pkg)}${r.zip ? `, ${relative(ROOT, r.zip)}` : ""}\n`);
}
