import { appendFileSync, existsSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { MCP_URL } from "./build-packages.mjs";
import { ROOT, version } from "./portable.mjs";

const publisher = "cusack-enterprise-software/hookieai-plugin";
const listings = [
  { name: "Community", id: "lst_0qolm66r39hb8zne" },
  { name: "Registry import", id: "mcp_io_github_bcusack1996_hookie_d3de9b71" },
];
const queries = ["Hookie", "shared project memory", "issue handoff", "contact form backend",
  "webhook replay", "durable workflows", "event dashboard"];
const sourceSkills = () => readdirSync(join(ROOT, "skills"), { withFileTypes: true })
  .filter(entry => entry.isDirectory() && existsSync(join(ROOT, "skills", entry.name, "SKILL.md")))
  .map(entry => entry.name).sort();

const live = row => row.status === "live" && row.install === MCP_URL;
const status = valid => valid ? "ok" : "mismatch";

async function observe(request, url, analyze, listing = false) {
  try {
    const response = await request(url, {
      method: "GET", credentials: "omit", redirect: "error", signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) {
      return { status: listing && response.status === 404 ? "mismatch" : "blocked", http: response.status };
    }
    return { http: response.status, ...analyze(await response.json()) };
  } catch {
    // A response may include arbitrary external text. Retain only the classified outcome.
    return { status: "blocked" };
  }
}

export async function checkCatalogs({ request = fetch, skills = sourceSkills() } = {}) {
  const checkedAt = new Date().toISOString();
  const index = await observe(request, "https://skills.sh/api/search?q=hookie&limit=100", data => {
    if (!Array.isArray(data?.skills) || !data.skills.every(row =>
      typeof row?.source === "string" && typeof row.skillId === "string" && typeof row.id === "string"))
      return { status: "blocked" };
    const entries = data.skills.slice(0, 100);
    const ranks = skills.map(skill => {
      const rank = entries.findIndex(row => row.source.toLowerCase() === publisher &&
        row.skillId === skill && row.id.toLowerCase() === publisher + "/" + skill) + 1;
      return { skill, rank: rank || null };
    });
    const missing = ranks.filter(row => !row.rank).map(row => row.skill);
    return { status: status(skills.length > 0 && !missing.length), indexed: skills.length - missing.length, missing, ranks };
  });

  const records = [];
  for (const { name, id } of listings) {
    const result = await observe(request, "https://api.agentalog.com/api/listings/" + id,
      row => ({ status: status(row?.id === id && live(row)) }), true);
    records.push({ name, id, ...result });
  }
  const searches = [];
  for (const q of queries) {
    const params = new URLSearchParams({ kind: "mcp", q, limit: "10" });
    const result = await observe(request, "https://agentalog.com/api/listings?" + params, data => {
      if (!Array.isArray(data?.items) || data.items.some(row => !row?.id || typeof row.id !== "string"))
        return { status: "blocked" };
      const matches = [];
      for (const [i, row] of data.items.slice(0, 10).entries()) {
        const listing = listings.find(entry => entry.id === row.id);
        if (listing) matches.push({ name: listing.name, rank: i + 1, valid: live(row) });
      }
      const valid = matches.every(hit => hit.valid) && (q !== "Hookie" || matches.length > 0);
      return { status: status(valid), rank: matches[0]?.rank ?? null, matches };
    });
    searches.push({ q, ...result });
  }
  const states = [index, ...records, ...searches].map(row => row.status);
  return { checkedAt, version: version(), status: states.includes("mismatch") ? "mismatch" :
    states.includes("blocked") ? "blocked" : "ok", skills: index, listings: records, queries: searches };
}

export function summary(report) {
  const { skills } = report;
  return [
    "## Hookie catalog visibility", "", report.checkedAt + " · plugin " + report.version, "",
    "These are catalog observations. Measure recommendations and successful connections separately.", "",
    "### skills.sh", "",
    skills.status === "blocked" ? "Search blocked" :
      skills.indexed + " of " + skills.ranks.length + " source skills indexed" +
      (skills.missing.length ? ". Missing " + skills.missing.join(", ") : ""),
    "", "### Agentalog", "",
    ...report.listings.map(row => "- " + row.name + " · " + row.status),
    "", "| Search | Status | Best rank in top ten |", "|---|---|---|",
    ...report.queries.map(row => "| " + row.q + " | " + row.status + " | " +
      (row.status === "blocked" ? "Unavailable" : row.rank ?? "No match") + " |"), "",
  ].join("\n");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const report = await checkCatalogs();
  if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(report, null, 2) + "\n");
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary(report));
  console.log(summary(report));
  if (report.status !== "ok") process.exitCode = report.status === "blocked" ? 2 : 1;
}
