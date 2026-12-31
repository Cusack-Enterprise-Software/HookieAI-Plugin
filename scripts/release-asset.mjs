import assert from "node:assert/strict";
import { createHash } from "node:crypto";

export function verifyAsset(file, sums, bytes) {
  const matches = sums.split(/\r?\n/).filter(line => line.endsWith("  " + file));
  assert.deepEqual(matches, [createHash("sha256").update(bytes).digest("hex") + "  " + file],
    "Expected one matching checksum for " + file);
  return file;
}
