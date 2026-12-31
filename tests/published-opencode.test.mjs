import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { verifyOpenCode, verifyPack } from "../scripts/verify-opencode.mjs";

const pkg = "@hookieai/opencode";
const registry = "https://registry.npmjs.org/" + pkg;
const tarball = registry + "/-/opencode-1.2.3.tgz";
const bytes = Buffer.from("synthetic release bytes");
const integrity = "sha512-" + createHash("sha512").update(bytes).digest("base64");
const attestations = { provenance: { predicateType: "https://slsa.dev/provenance/v1" } };
const metadata = { name: pkg, version: "1.2.3", dist: { tarball, integrity, attestations } };

function fixture(responses) {
  const calls = [];
  const verify = (tag = "v1.2.3") => verifyOpenCode(tag, bytes, {
    attempts: 3, pause: async () => {},
    request: async (url, options) => {
      calls.push([url, options.redirect, options.credentials]);
      const response = responses.shift();
      if (response instanceof Error) throw response;
      return response;
    },
  });
  return { calls, verify };
}

test("checks the exact version and tarball without following redirects or sending credentials", async () => {
  const { calls, verify } = fixture([Response.json(metadata), new Response(bytes)]);
  await verify();
  assert.deepEqual(calls, [
    [registry + "/1.2.3", "error", "omit"],
    [tarball, "error", "omit"],
  ]);
});

test("an occupied version with other bytes, a missing integrity or a foreign tarball fails closed", async () => {
  for (const other of [
    { ...metadata, version: "1.2.4" },
    { ...metadata, name: "other" },
    { ...metadata, dist: { ...metadata.dist, integrity: undefined } },
    { ...metadata, dist: { ...metadata.dist, integrity: "sha512-elsewhere" } },
    { ...metadata, dist: { ...metadata.dist, tarball: "https://example.invalid/other.tgz" } },
    { ...metadata, dist: { ...metadata.dist, attestations: { provenance: { predicateType: "wrong" } } } },
  ]) {
    const { calls, verify } = fixture([Response.json(other)]);
    await assert.rejects(verify());
    assert.equal(calls.length, 1);
  }
  for (const wrong of [Buffer.from("other"), Buffer.alloc(bytes.length), Buffer.alloc(bytes.length + 1)]) {
    const { calls, verify } = fixture([Response.json(metadata), new Response(wrong)]);
    await assert.rejects(verify(), /tarball/);
    assert.equal(calls.length, 2);
  }
});

test("temporary errors and delayed provenance recover within the retry budget", async () => {
  const pending = { ...metadata, dist: { tarball, integrity } };
  for (const first of [new Response(null, { status: 404 }), new Response(null, { status: 429 }),
    new Response(null, { status: 503 }), new TypeError("network"), Response.json(pending)]) {
    const { calls, verify } = fixture([first, Response.json(metadata), new Response(bytes)]);
    await verify();
    assert.equal(calls.length, 3);
  }
  const { calls, verify } = fixture(Array.from({ length: 3 }, () => Response.json(pending)));
  await assert.rejects(verify(), /provenance/);
  assert.equal(calls.length, 3);
});

test("bad tags, forbidden registry replies and oversized metadata cannot trigger a download", async () => {
  const f = fixture([]);
  await assert.rejects(f.verify("v1.2.3/../../other"));
  assert.equal(f.calls.length, 0);
  for (const response of [new Response(null, { status: 403 }), new Response(Buffer.alloc(1_048_577))]) {
    const { calls, verify } = fixture([response]);
    await assert.rejects(verify());
    assert.equal(calls.length, 1);
  }
});

test("npm 11 and npm 12 pack reports identify one exact package including setup templates", () => {
  const paths = ["skills/hookie-setup/templates/managed-block.md", "index.js", "package.json"];
  const filename = "hookieai-opencode-1.2.3.tgz";
  const files = paths.map(path => ({ path })).reverse();
  const pack = { name: pkg, version: "1.2.3", filename, files };
  const check = report => verifyPack("v1.2.3", report, paths);
  assert.equal(check([pack]), filename);
  assert.equal(check({ [pkg]: pack }), filename);
  for (const invalid of [[], [pack, pack], {}, { other: pack }, { [pkg]: pack, other: pack }])
    assert.throws(() => check(invalid));
  for (const patch of [
    { name: "wrong" }, { version: "2.0.0" }, { filename: "../" + filename },
    { files: files.slice(0, 2) }, { files: [...files, files[0]] }, { files: [...files, { path: "extra" }] },
  ]) {
    const wrong = { ...pack, ...patch };
    assert.throws(() => check([wrong]));
    assert.throws(() => check({ [pkg]: wrong }));
  }
});
