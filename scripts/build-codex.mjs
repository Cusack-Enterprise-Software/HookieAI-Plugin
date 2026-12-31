#!/usr/bin/env node
// Builds the Codex (OpenAI) plugin package from this repository, for upload in
// the OpenAI plugin submission portal:
//
//   node scripts/build-codex.mjs            -> dist/codex/hookie/ and dist/hookie-codex-<version>.zip
//
// Use the same portable package for marketplace installs and OpenAI review.
// No dependencies; the ZIP is written with the system `zip`.

import { mkdirSync, rmSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { ROOT, version as pluginVersion } from "./portable.mjs";

import { buildCodexPackage } from "./build-packages.mjs";

export { REWRITES, FORBIDDEN } from "./portable.mjs";

export function build({ out = join(ROOT, "dist"), zip = true } = {}) {
  const version = pluginVersion();
  const pkg = join(out, "codex", "hookie");
  rmSync(join(out, "codex"), { recursive: true, force: true });
  mkdirSync(pkg, { recursive: true });
  buildCodexPackage(pkg);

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
