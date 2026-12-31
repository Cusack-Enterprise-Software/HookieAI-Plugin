import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { TOOLS } from "../scripts/build-packages.mjs";
import { compareZips } from "../scripts/release-zips.mjs";

test("release ZIPs must agree with the exact Git source even if checksums were replaced", t => {
  const dir = mkdtempSync(join(tmpdir(), "hookie-zips-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const tools = ["claude", ...TOOLS, "handoff"];
  const source = tool => Buffer.from("fixture " + tool);
  const check = () => compareZips(dir, "1.2.3", source);
  const write = change => {
    const sums = tools.map(tool => {
      const file = "hookie-" + tool + "-1.2.3.zip";
      const bytes = source(change === tool ? "other" : tool);
      writeFileSync(join(dir, file), bytes);
      return createHash("sha256").update(bytes).digest("hex") + "  " + file;
    });
    writeFileSync(join(dir, "SHA256SUMS"), sums.join("\n"));
  };
  write();
  assert.equal(check(), tools.length);
  writeFileSync(join(dir, "hookie-codex-1.2.3.zip"), "broken");
  assert.throws(check, /checksum/);
  write("codex");
  assert.throws(check, /differs from its Git source/);
  write();
  writeFileSync(join(dir, "extra.zip"), "");
  assert.throws(check, /inventory/);
  rmSync(join(dir, "extra.zip"));
  rmSync(join(dir, "hookie-handoff-1.2.3.zip"));
  assert.throws(check, /inventory/);
});
