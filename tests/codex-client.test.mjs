import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { comparePackage, verifyListing } from "../scripts/check-codex.mjs";
import { ROOT, version } from "../scripts/portable.mjs";

test("the Codex receipt rejects a disabled plugin, a fallback package or the wrong marketplace", () => {
  const item = {
    pluginId: "hookie@hookie", version: version(), installed: true, enabled: true,
    authPolicy: "ON_INSTALL", installPolicy: "AVAILABLE",
    source: { source: "local", path: join(ROOT, "packages/codex") },
    marketplaceSource: { sourceType: "local", source: ROOT },
  };
  const check = override => verifyListing({ installed: [{ ...item, ...override }] }, ROOT, false, true);
  check({});
  for (const mismatch of [
    { enabled: false }, { installed: false }, { version: "0.0.0" }, { authPolicy: "NONE" },
    { source: { source: "local", path: ROOT } }, { pluginId: "hookie@other" },
    { marketplaceSource: { sourceType: "local", source: join(ROOT, "other") } },
  ]) assert.throws(() => check(mismatch));
  assert.throws(() => verifyListing({ installed: [item] }, ROOT, true, true));
});

test("the installed Codex tree must have the reviewed bytes with no extra files or links", t => {
  const base = mkdtempSync(join(tmpdir(), "hookie-codex-compare-"));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const source = join(ROOT, "packages/codex");
  const cache = join(base, "cache");
  cpSync(source, cache, { recursive: true });
  assert(comparePackage(source, cache) > 0);
  const mcp = join(cache, "mcp.json");
  writeFileSync(mcp, "{}");
  assert.throws(() => comparePackage(source, cache), /bytes differ/);
  rmSync(mcp);
  assert.throws(() => comparePackage(source, cache), /file list/);
  cpSync(join(source, "mcp.json"), mcp);
  const extra = join(cache, "unexpected");
  writeFileSync(extra, "extra");
  assert.throws(() => comparePackage(source, cache), /file list/);
  if (process.platform !== "win32") {
    rmSync(extra);
    symlinkSync(mcp, extra);
    assert.throws(() => comparePackage(source, cache), /link or special file/);
  }
});
