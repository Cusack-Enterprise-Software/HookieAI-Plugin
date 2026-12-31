#!/usr/bin/env node
// Keeps agentic-context/ (the archive of what was debated, proposed and
// decided while this project was built) in the shape its README promises:
//
//   1. every threads/NN-slug/ folder has a summary.md with a "# Title" line and
//      "- **Thread:**", "- **Dates:**" and "- **Status:**" lines;
//   2. agentic-context/README.md links every thread folder, and links none
//      that does not exist;
//   3. no file in the archive carries a credential in a well-known format.
//
// It cannot tell whether a piece of work was archived at all; that rule lives
// in CLAUDE.md / AGENTS.md. It only stops the archive drifting out of shape or
// leaking a secret.
//
// Hookie is primary for the folder and git is the fallback: files Hookie
// renders (thread summaries, README rows, DECISIONS.md lines ending in a
// <!-- hookie:decision ... --> marker) are committed by agents and checked
// here like any other, so a summary recorded in Hookie without its Thread,
// Dates and Status lines fails the same way a hand-written one would.
//
// Run:  node .github/scripts/check-agentic-context.mjs [path/to/agentic-context]
// With no argument it checks agentic-context/ at the repository root (two
// levels above this script), or AGENTIC_CONTEXT_DIR when that is set.
// No dependencies. Node 18 or later.
import { readdirSync, readFileSync, lstatSync } from "node:fs";
import { join, dirname, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(
  process.argv[2] ||
    process.env.AGENTIC_CONTEXT_DIR ||
    join(dirname(fileURLToPath(import.meta.url)), "..", "..", "agentic-context"),
);
const errors = [];
const show = (p) => "agentic-context/" + relative(ROOT, p).split("\\").join("/");

const info = (p) => lstatSync(p, { throwIfNoEntry: false });

if (!info(ROOT)?.isDirectory()) {
  console.error(`agentic-context check failed: ${ROOT} is missing`);
  process.exit(1);
}

for (const f of ["README.md", "DECISIONS.md"]) {
  if (!info(join(ROOT, f))?.isFile()) errors.push(`agentic-context/${f} must be a regular file`);
}

// 1. thread folders
const threadsDir = join(ROOT, "threads");
const hasThreads = info(threadsDir)?.isDirectory();
const threads = hasThreads
  ? readdirSync(threadsDir).filter((d) => info(join(threadsDir, d))?.isDirectory())
  : [];
if (!hasThreads) errors.push("agentic-context/threads/ is missing");

for (const d of threads) {
  if (!/^\d{2,3}-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(d)) {
    errors.push(`threads/${d}: folder name must be NN-kebab-slug (for example 01-first-thread)`);
  }
  const summary = join(threadsDir, d, "summary.md");
  if (!info(summary)?.isFile()) {
    errors.push(`threads/${d}: summary.md is missing`);
    continue;
  }
  const s = readFileSync(summary, "utf8");
  if (!/^# \S/m.test(s)) errors.push(`threads/${d}/summary.md: needs a "# Title" line`);
  for (const field of ["Thread", "Dates", "Status"]) {
    if (!new RegExp(`^- \\*\\*${field}:\\*\\*`, "m").test(s)) {
      errors.push(`threads/${d}/summary.md: needs a "- **${field}:**" line`);
    }
  }
}
const nums = threads.map((d) => d.split("-")[0]);
for (const n of new Set(nums)) {
  if (nums.filter((x) => x === n).length > 1) errors.push(`threads/: number ${n} is used twice`);
}

// 2. README index
const readme = info(join(ROOT, "README.md"))?.isFile() ? readFileSync(join(ROOT, "README.md"), "utf8") : "";
for (const d of threads) {
  if (!readme.includes(`threads/${d}/`)) errors.push(`README.md: thread ${d} is not in the index`);
}
for (const [, d] of readme.matchAll(/\]\(\.?\/?threads\/([^/)]+)\//g)) {
  if (!threads.includes(d)) errors.push(`README.md: links threads/${d}, which does not exist`);
}

// 3. credentials
const SECRET = [
  ["private key", /-----BEGIN [A-Z0-9 ]*PRIVATE KEY( BLOCK)?-----/],
  ["AWS access key id", /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/],
  ["GitHub token", /\bgh[pousr]_[A-Za-z0-9]{30,}/],
  ["GitHub fine-grained token", /\bgithub_pat_[A-Za-z0-9_]{30,}/],
  ["Slack token", /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
  ["Stripe key", /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{10,}/],
  ["webhook signing secret", /\bwhsec_[A-Za-z0-9]{10,}/],
  ["Google API key", /\bAIza[0-9A-Za-z_-]{35}/],
  ["npm token", /\bnpm_[A-Za-z0-9]{30,}/],
  ["Docker Hub token", /\bdckr_pat_[A-Za-z0-9_-]{10,}/],
  ["JSON Web Token", /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/],
  ["Hookie API key", /\bhk_[A-Za-z0-9_-]{20,}/],
  ["Hookie claim token", /\bhkc_[A-Za-z0-9_-]{16,}/],
];
const TEXT = /\.(md|mdx|json|html?|txt|csv|mjs|cjs|js|ts|ya?ml|toml|env)$/i;
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = lstatSync(p);
    if (st.isSymbolicLink()) errors.push(`${show(p)}: archive entries must not be symbolic links`);
    else if (st.isDirectory()) walk(p);
    else if (st.isFile() && TEXT.test(name) && st.size <= 5 * 1024 * 1024) {
      const body = readFileSync(p, "utf8");
      for (const [label, re] of SECRET) {
        if (re.test(body)) errors.push(`${show(p)}: looks like a ${label}; replace it with [REDACTED: ${label}]`);
      }
    }
  }
}
walk(ROOT);

if (errors.length) {
  console.error("agentic-context check failed:\n- " + errors.join("\n- "));
  console.error('\nSee agentic-context/README.md, "Keeping it up to date".');
  process.exit(1);
}
console.log(`agentic-context OK: ${threads.length} thread folder(s), index and secret scan clean`);
