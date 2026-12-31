import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { ROOT } from "./portable.mjs";
import { TOOLS } from "./build-packages.mjs";
import { verifyAsset } from "./release-asset.mjs";

const git = (...args) => execFileSync("git", args, {
  cwd: ROOT, env: { ...process.env, TZ: "UTC" }, maxBuffer: 16 * 1024 * 1024,
});

export function archives(sha) {
  const mtime = git("show", "-s", "--format=%cI", sha).toString().trim();
  return tool => {
    const prefix = tool === "handoff" ? "hookie-handoff/" : "hookie/";
    const source = tool === "claude"
      ? [sha, "--", ".claude-plugin", ".mcp.json", "skills", "commands", "hooks", "scripts/manifest.mjs",
         "scripts/write-block.mjs", "README.md", "LICENSE", "NOTICE"]
      : [sha + ":" + (tool === "handoff" ? "clients/openclaw/hookie-handoff" : "packages/" + tool)];
    return git("archive", "--format=zip", "--mtime=" + mtime, "--prefix=" + prefix, ...source);
  };
}

export function compareZips(dir, version, build) {
  const sums = readFileSync(join(dir, "SHA256SUMS"), "utf8");
  const tools = ["claude", ...TOOLS, "handoff"];
  const files = tools.map(tool => "hookie-" + tool + "-" + version + ".zip");
  assert.deepEqual(readdirSync(dir).filter(file => file.endsWith(".zip")).sort(), [...files].sort(),
    "Unexpected release ZIP inventory");
  for (const [i, file] of files.entries()) {
    const bytes = readFileSync(join(dir, file));
    verifyAsset(file, sums, bytes);
    assert.ok(bytes.equals(build(tools[i])), file + " differs from its Git source");
  }
  return files.length;
}

function published(tag, dir) {
  assert.match(tag, /^v[0-9]+\.[0-9]+\.[0-9]+$/);
  const sha = git("rev-parse", "--verify", "refs/tags/" + tag + "^{commit}").toString().trim();
  git("merge-base", "--is-ancestor", sha, "HEAD");
  const manifest = JSON.parse(git("show", sha + ":.claude-plugin/plugin.json"));
  assert.equal("v" + manifest.version, tag);
  const count = compareZips(dir, manifest.version, archives(sha));
  console.log("Verified all " + count + " published ZIPs against SHA256SUMS and " + tag + " at " + sha);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  assert.equal(process.argv.length, 4, "Expected a release tag and directory");
  published(process.argv[2], process.argv[3]);
}
