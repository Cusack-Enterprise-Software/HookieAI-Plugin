import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync, statSync, mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { join, resolve, relative } from "node:path";
import { spawnSync } from "node:child_process";
import { ROOT, tmp, fake } from "./helpers.mjs";

const read = (p) => JSON.parse(readFileSync(join(ROOT, p), "utf8"));

test("plugin.json parses and has the required fields", () => {
  const p = read(".claude-plugin/plugin.json");
  assert.equal(p.name, "hookie");
  assert.match(p.version, /^\d+\.\d+\.\d+$/);
  assert.equal(p.author?.name, "Hookie");
  assert.equal(p.homepage, "https://hookie.ai");
  assert.equal(p.repository, "https://github.com/Cusack-Enterprise-Software/HookieAI-Plugin");
  assert.equal(p.license, "Apache-2.0");
  assert.ok(p.description);
  assert.equal(read("package.json").version, p.version);
});

test("marketplace.json lists the plugin at ./ under the same name", () => {
  const m = read(".claude-plugin/marketplace.json");
  assert.equal(m.name, "hookie");
  assert.ok(m.owner?.name);
  assert.equal(m.plugins.length, 1);
  assert.equal(m.plugins[0].name, "hookie");
  assert.equal(m.plugins[0].source, "./");
  const pluginRoot = resolve(ROOT, m.plugins[0].source);
  assert.equal(read(join(relative(ROOT, pluginRoot), ".claude-plugin/plugin.json")).name, m.plugins[0].name);
});

test(".mcp.json points at the hosted Hookie MCP server with no credentials", () => {
  const m = read(".mcp.json");
  const s = m.mcpServers.hookie;
  assert.equal(s.type, "http");
  assert.equal(s.url, "https://app.hookie.ai/mcp");
  assert.equal(s.headers, undefined, "the plugin never ships a token; each user signs in with OAuth");
  assert.equal(s.env, undefined);
});

test("hooks.json parses and every script it runs exists", () => {
  const h = read("hooks/hooks.json");
  const events = Object.keys(h.hooks);
  assert.deepEqual(events.sort(), ["PreCompact", "PreToolUse", "SessionStart", "Stop"]);
  for (const ev of events) {
    for (const group of h.hooks[ev]) {
      for (const handler of group.hooks) {
        assert.equal(handler.type, "command");
        const m = handler.command.match(/\$\{CLAUDE_PLUGIN_ROOT\}\/([^"]+)/);
        assert.ok(m, handler.command);
        assert.ok(existsSync(join(ROOT, m[1])), m[1]);
      }
    }
  }
});

test("commands and skills exist with frontmatter", () => {
  for (const c of ["setup", "status", "sync"]) {
    const body = readFileSync(join(ROOT, "commands", `${c}.md`), "utf8");
    assert.match(body, /^---\ndescription: .+\n/);
  }
  for (const s of readdirSync(join(ROOT, "skills"))) {
    const body = readFileSync(join(ROOT, "skills", s, "SKILL.md"), "utf8");
    assert.match(body, new RegExp(`^---\\nname: ${s}\\ndescription: .+`));
    // A colon followed by whitespace breaks unquoted YAML and hides the skill from skills --list.
    const description = /^description: (.+)$/m.exec(body)[1];
    if (!/^["']/.test(description)) assert.doesNotMatch(description, /:\s/, s);
  }
});

test("templates referenced by the commands exist", () => {
  for (const c of ["setup", "status", "sync"]) {
    const body = readFileSync(join(ROOT, "commands", `${c}.md`), "utf8");
    for (const [, p] of body.matchAll(/\$\{CLAUDE_PLUGIN_ROOT\}\/([\w./-]+)/g)) {
      assert.ok(existsSync(join(ROOT, p)), `${c}.md references ${p}`);
    }
  }
});

test("the managed block has both markers once", () => {
  const b = readFileSync(join(ROOT, "templates", "managed-block.md"), "utf8");
  assert.equal(b.split("<!-- hookie:begin -->").length, 2);
  assert.equal(b.split("<!-- hookie:end -->").length, 2);
});

// Public copy must not credit a coding tool or carry commit trailers.
test("no tool-attribution lines in the repository's files", () => {
  const banned = [new RegExp("Co-" + "Authored-By", "i"), new RegExp("Generated " + "with", "i"), new RegExp("written by " + "Claude", "i")];
  const walk = (d) =>
    readdirSync(d).flatMap((n) => {
      if (n === ".git" || n === "node_modules") return [];
      const p = join(d, n);
      return statSync(p).isDirectory() ? walk(p) : [p];
    });
  for (const f of walk(ROOT)) {
    if (/\.png$/.test(f)) continue;
    const body = readFileSync(f, "utf8");
    for (const re of banned) assert.doesNotMatch(body, re, relative(ROOT, f));
  }
});

test("templates/check-agentic-context.mjs passes a good archive and fails a bad one", () => {
  const script = join(ROOT, "templates", "check-agentic-context.mjs");
  const ac = join(tmp(), "agentic-context");
  mkdirSync(join(ac, "threads", "01-first-thread"), { recursive: true });
  writeFileSync(join(ac, "DECISIONS.md"), "# Decisions\n");
  writeFileSync(join(ac, "README.md"), "| 01 | [First](threads/01-first-thread/summary.md) | done | x |\n");
  writeFileSync(
    join(ac, "threads", "01-first-thread", "summary.md"),
    "# First\n\n- **Thread:** #1\n- **Dates:** 2026-01-01\n- **Status:** shipped\n",
  );
  const ok = spawnSync(process.execPath, [script, ac], { encoding: "utf8" });
  assert.equal(ok.status, 0, ok.stderr);

  // a folder missing from the index, without a summary
  mkdirSync(join(ac, "threads", "02-second"));
  let bad = spawnSync(process.execPath, [script, ac], { encoding: "utf8" });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /02-second: summary\.md is missing/);
  assert.match(bad.stderr, /thread 02-second is not in the index/);

  // a credential
  writeFileSync(join(ac, "threads", "02-second", "summary.md"), `# S\n- **Thread:** x\n- **Dates:** x\n- **Status:** x\n${fake.github()}\n`);
  writeFileSync(join(ac, "README.md"), "[a](threads/01-first-thread/summary.md) [b](threads/02-second/summary.md)\n");
  bad = spawnSync(process.execPath, [script, ac], { encoding: "utf8" });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /looks like a GitHub token/);
  assert.ok(!bad.stderr.includes(fake.github()));

  // a summary missing a field, and a dangling link
  writeFileSync(join(ac, "threads", "02-second", "summary.md"), "# S\n- **Thread:** x\n- **Dates:** x\n");
  writeFileSync(join(ac, "README.md"), "[a](threads/01-first-thread/summary.md) [b](threads/02-second/summary.md) [c](threads/09-gone/summary.md)\n");
  bad = spawnSync(process.execPath, [script, ac], { encoding: "utf8" });
  assert.match(bad.stderr, /needs a "- \*\*Status:\*\*" line/);
  assert.match(bad.stderr, /links threads\/09-gone/);
});


test("archive checker reports a linked directory without traversing it", () => {
  const ac = join(tmp(), "agentic-context");
  mkdirSync(join(ac, "threads"), { recursive: true });
  writeFileSync(join(ac, "README.md"), "# Archive\n");
  writeFileSync(join(ac, "DECISIONS.md"), "# Decisions\n");
  symlinkSync(tmp(), join(ac, "linked"), "dir");
  const result = spawnSync(process.execPath, [join(ROOT, "templates", "check-agentic-context.mjs"), ac], { encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /linked: archive entries must not be symbolic links/);
});
