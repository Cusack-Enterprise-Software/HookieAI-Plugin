import test from "node:test";
import assert from "node:assert/strict";
import { checkCatalogs, summary } from "../scripts/check-catalogs.mjs";

const source = "cusack-enterprise-software/hookieai-plugin";
const skill = (skillId, publisher = source) => ({
  skillId, source: publisher, id: publisher + "/" + skillId, name: skillId,
});
const hits = [
  "lst_0qolm66r39hb8zne",
  "mcp_io_github_bcusack1996_hookie_d3de9b71",
].map(id => ({ id, status: "live", install: "https://app.hookie.ai/mcp" }));

function run(overrides = {}) {
  const calls = [];
  const request = async (url, options) => {
    calls.push([url, options]);
    const u = new URL(url);
    const id = u.pathname.split("/").pop();
    if (u.hostname === "skills.sh") return Response.json({ skills: overrides.skills ?? [skill("alpha"), skill("beta")] });
    if (u.hostname === "api.agentalog.com") {
      const listing = hits.find(h => h.id === id);
      return overrides.record?.(listing) ?? Response.json(listing);
    }
    const q = u.searchParams.get("q");
    if (q === "Hookie") return Response.json({ items: overrides.branded ?? hits });
    if (q === "durable workflows") return overrides.durable?.() ?? Response.json({ items: [{ id: "other" }, ...hits] });
    return Response.json({ items: [] });
  };
  return checkCatalogs({ request, skills: ["alpha", "beta"] }).then(report => ({ report, calls }));
}

test("records one best rank per query and both exact matches using only public requests", async () => {
  const { report, calls } = await run();
  assert.equal(report.status, "ok");
  assert.equal(report.queries.length, 7);
  assert.equal(report.queries[0].rank, 1);
  assert.equal(report.queries[1].rank, null);
  const match = report.queries.find(row => row.q === "durable workflows");
  assert.equal(match.rank, 2);
  assert.deepEqual(match.matches.map(hit => hit.rank), [2, 3]);
  assert.equal(calls.length, 10);
  for (const [url, opts] of calls) {
    assert.ok(["skills.sh", "api.agentalog.com", "agentalog.com"].includes(new URL(url).hostname));
    assert.equal(opts.redirect, "error");
    assert.equal(opts.credentials, "omit");
    assert.equal(opts.method, "GET");
    assert.equal(opts.headers, undefined);
    assert.ok(opts.signal);
  }
});

test("lookalikes, duplicate hits, mismatched IDs and unindexed source skills cannot count as complete", async () => {
  const { report } = await run({ skills: [
    skill("alpha"), skill("alpha"), skill("beta", source + "-copy"),
    { ...skill("beta"), id: "another/beta" },
  ] });
  assert.equal(report.status, "mismatch");
  assert.deepEqual(report.skills.missing, ["beta"]);
  assert.equal(report.skills.indexed, 1);
});

test("checks each live record and every matching search hit including secondary entries", async () => {
  for (const changes of [{ status: "removed" }, { install: "https://invalid.example/" }, { id: "wrong" }]) {
    const { report } = await run({ record: h => Response.json({ ...h, ...changes }) });
    assert.equal(report.status, "mismatch");
  }
  const { report } = await run({ branded: [hits[0], { ...hits[1], install: "https://invalid.example/" }] });
  assert.equal(report.status, "mismatch");
  const missing = await run({ branded: [...Array(10).fill({ id: "different" }), ...hits] });
  assert.equal(missing.report.status, "mismatch");
  assert.equal(missing.report.queries[0].rank, null);
});

test("blocked observations never count as misses or expose upstream content and do not stop later probes", async () => {
  for (const durable of [
    () => { throw Error("private body"); },
    () => new Response("private body", { status: 503 }),
    () => new Response("private body"),
    () => Response.json({ items: [{ name: "private body" }] }),
  ]) {
    const { report } = await run({ durable });
    const row = report.queries.find(result => result.q === "durable workflows");
    assert.equal(row.status, "blocked");
    assert.ok(!Object.hasOwn(row, "rank"));
    assert.equal(report.queries.at(-1).status, "ok");
    assert.equal(report.status, "blocked");
    assert.ok(!JSON.stringify(report).includes("private body"));
    assert.match(summary(report), /blocked/);
  }
});

test("missing direct records fail the check even when both listings still appear in search", async () => {
  for (const [http, status] of [[404, "mismatch"], [429, "blocked"], [503, "blocked"]]) {
    const { report } = await run({ record: () => new Response("untrusted response", { status: http }) });
    assert.equal(report.status, status);
    assert.deepEqual(report.listings.map(row => row.status), [status, status]);
    assert.equal(report.queries[0].rank, 1);
    assert.ok(!summary(report).includes("untrusted response"));
  }
});

test("an unusable skills index is blocked and does not produce invented missing skills", async () => {
  const { report } = await run({ skills: [{ error: "upstream unavailable" }] });
  assert.equal(report.status, "blocked");
  assert.equal(report.skills.status, "blocked");
  assert.equal(Object.hasOwn(report.skills, "missing"), false);
  assert.equal(report.listings.length, 2);
  assert.equal(report.queries.length, 7);
});
