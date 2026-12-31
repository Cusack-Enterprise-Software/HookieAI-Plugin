import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";

const name = "@hookieai/opencode";
const registry = "https://registry.npmjs.org/" + name;

class Pending extends Error {}

async function read(request, url, limit, label) {
  const response = await request(url, {
    redirect: "error", credentials: "omit", signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    await response.body?.cancel();
    const status = response.status;
    const Failure = [404, 408, 429].includes(status) || status >= 500 ? Pending : Error;
    throw new Failure(label + " returned HTTP " + status);
  }
  assert.ok(response.body, label + " had no body");
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    assert.ok(size <= limit, label + " exceeded the byte limit");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function versionOf(tag) {
  assert.match(tag, /^v[0-9]+\.[0-9]+\.[0-9]+$/, "Expected a vX.Y.Z release tag");
  return tag.slice(1);
}

export function verifyPack(tag, report, files) {
  const version = versionOf(tag);
  if (!Array.isArray(report)) assert.deepEqual(Object.keys(report), [name], "Unexpected npm pack keys");
  const packages = Object.values(report);
  assert.equal(packages.length, 1, "Expected a single npm pack result");
  const [pack] = packages;
  assert.equal(pack.name, name);
  assert.equal(pack.version, version);
  assert.equal(pack.filename, "hookieai-opencode-" + version + ".tgz");
  assert.deepEqual(pack.files.map(file => file.path).sort(), [...files].sort(), "npm pack file list differs from the generated package");
  return pack.filename;
}

export async function verifyOpenCode(tag, bytes, { request = fetch, attempts = 15, pause = delay } = {}) {
  const version = versionOf(tag);
  const expected = "sha512-" + createHash("sha512").update(bytes).digest("base64");
  const tarball = registry + "/-/opencode-" + version + ".tgz";
  for (let attempt = 1; ; attempt++) {
    try {
      const data = JSON.parse(await read(request, registry + "/" + version, 1_048_576, "npm metadata"));
      assert.ok(data?.name === name, "Unexpected npm package");
      assert.ok(data.version === version, "Unexpected npm version");
      assert.ok(data.dist?.tarball === tarball, "Unexpected npm tarball URL");
      assert.ok(data.dist.integrity === expected, "npm integrity differs from the release");
      const predicate = data.dist.attestations?.provenance?.predicateType;
      if (!predicate) throw new Pending("npm has no provenance metadata for this version");
      assert.ok(predicate === "https://slsa.dev/provenance/v1", "Unexpected provenance type");
      const actual = await read(request, tarball, bytes.length, "npm tarball");
      assert.ok(bytes.equals(actual), "npm tarball differs from the release");
      return;
    } catch (error) {
      const retry = error instanceof Pending || error instanceof TypeError || error.name === "TimeoutError";
      if (!retry || attempt >= attempts) throw error;
      await pause(10000);
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , tag, directory] = process.argv;
  const file = join(directory, "hookieai-opencode-" + versionOf(tag) + ".tgz");
  await verifyOpenCode(tag, await readFile(file));
  console.log("Verified npm tarball, SHA-512 and SLSA provenance metadata for", name, tag);
}
