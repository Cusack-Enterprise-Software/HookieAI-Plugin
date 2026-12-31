import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { DESCRIPTION, MCP_URL, PROMPTS, TOOLS, drift } from "../scripts/build-packages.mjs";
import { FORBIDDEN, ROOT, SKILLS, walk } from "../scripts/portable.mjs";

// The committed packages for GitHub Copilot, Antigravity and OpenCode, checked
// against each tool's published manifest rules:
//   Agent Plugins 1.0 (agent-plugins.org/schemas/1.0.0), as awesome-copilot's intake requires;
//   antigravity.google/docs/build-plugins (fields required for the Marketplace);
//   @opencode/plugin 2.x (Plugin.define({ id, setup(ctx) })).

const P = (tool, ...f) => join(ROOT, "packages", tool, ...f);
const read = (tool, f) => JSON.parse(readFileSync(P(tool, f), "utf8"));
const claude = JSON.parse(readFileSync(join(ROOT, ".claude-plugin", "plugin.json"), "utf8"));

test("packages/ matches a fresh build (run npm run build:packages)", () => {
  assert.deepEqual(drift(), []);
});

for (const tool of TOOLS) {
  test(`${tool}: portable skills, named for their folders, with no Claude-only wording`, () => {
    assert.deepEqual(readdirSync(P(tool, "skills")).sort(), SKILLS);
    for (const s of SKILLS) {
      const t = readFileSync(P(tool, "skills", s, "SKILL.md"), "utf8");
      const fm = /^---\n([\s\S]*?)\n---\n/.exec(t)?.[1] ?? "";
      assert.match(fm, new RegExp(`^name: ${s}$`, "m"));
      const d = /^description: (.+)$/m.exec(fm)?.[1] ?? "";
      assert.ok(d.length > 0 && d.length <= 1024, `${s} description 1..1024`);
      for (const re of FORBIDDEN) assert.doesNotMatch(t, re, `${tool}/${s}: ${re}`);
    }
  });

  test(`${tool}: no hooks, commands, Claude files or secrets`, () => {
    const files = walk(P(tool)).map((f) => f.slice(P(tool).length + 1));
    for (const f of files) assert.doesNotMatch(f, /^(hooks|commands)\/|^hooks\.json$|^\.mcp\.json$|^\.claude|CLAUDE\.md$|^com\.github\.copilot\//, f);
    for (const f of walk(P(tool)).filter((p) => /\.(md|json|mjs|js|yml)$/.test(p))) {
      const t = readFileSync(f, "utf8");
      assert.doesNotMatch(t, /(ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{40,}|sk-[A-Za-z0-9]{32,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----\n[A-Za-z0-9+/]{40})/, f);
      assert.doesNotMatch(t, /clientSecret|client_secret/, f);
    }
    assert.ok(existsSync(P(tool, "LICENSE")) && existsSync(P(tool, "README.md")));
  });
}

test("copilot: Agent Plugins 1.0 manifest and mcp.json", () => {
  const m = read("copilot", "plugin.json");
  assert.equal(m.$schema, "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json");
  assert.match(m.name, /^(?!.*(?:--|\.\.))[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/);
  const allowed = ["$schema", "name", "version", "description", "author", "homepage", "repository", "license", "keywords", "extensions"];
  for (const k of Object.keys(m)) assert.ok(allowed.includes(k), `unknown field ${k}`);
  for (const k of Object.keys(m.author)) assert.ok(["name", "email", "url"].includes(k));
  assert.equal(m.version, claude.version);
  assert.match(m.version, /^\d+\.\d+\.\d+$/);
  assert.match(m.repository, /^https:\/\/github\.com\/[^/]+\/[^/]+$/);
  for (const k of m.keywords) assert.match(k, /^[a-z0-9]+(-[a-z0-9]+)*$/, "keywords are lowercase hyphenated tags");
  assert.equal(m.license, "Apache-2.0");

  const mcp = read("copilot", "mcp.json");
  assert.equal(mcp.$schema, "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json");
  assert.deepEqual(Object.keys(mcp).sort(), ["$schema", "mcpServers"]);
  assert.deepEqual(mcp.mcpServers, { hookie: { type: "streamable-http", url: MCP_URL } });
});

test("antigravity: manifest has every field the Marketplace requires", () => {
  const m = read("antigravity", "plugin.json");
  assert.equal(m.$schema, "https://antigravity.google/schemas/v1/plugin.json");
  assert.match(m.name, /^[a-z0-9]+(-[a-z0-9]+)*$/);
  for (const k of ["displayName", "description", "version", "logo", "author"]) assert.ok(m[k], `${k} required for the Marketplace`);
  assert.ok(m.description.length >= 120 && m.description.length <= 160, "description 120-160 characters");
  assert.equal(m.version, claude.version);
  assert.ok(m.suggestedPrompts.length <= 3 && m.suggestedPrompts.every((p) => /\S/.test(p)));
  assert.match(m.homepage, /^https:\/\//);
  assert.match(m.author.url, /^https:\/\//);
  for (const k of m.keywords) assert.equal(k, k.toLowerCase());
  const allowed = ["$schema", "name", "displayName", "description", "version", "disabled", "logo", "suggestedPrompts", "skills", "author", "homepage", "repository", "license", "keywords", "extensions"];
  for (const k of Object.keys(m)) assert.ok(allowed.includes(k), `unknown field ${k}`);

  assert.match(m.logo, /^(?![A-Za-z][A-Za-z0-9+.-]*:)(?!\/)\S.*\.png$/);
  const buf = readFileSync(P("antigravity", m.logo));
  assert.equal(buf.subarray(1, 4).toString(), "PNG");
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  assert.equal(w, h, "square logo");
  assert.ok(w >= 128, "logo at least 128x128");

  const mcp = read("antigravity", "mcp_config.json");
  assert.deepEqual(mcp, { mcpServers: { hookie: { url: MCP_URL } } });
});

test("all listings share one description and the same prompts", () => {
  assert.equal(read("copilot", "plugin.json").description, DESCRIPTION);
  assert.equal(read("opencode", "package.json").description, DESCRIPTION);
  assert.deepEqual(read("antigravity", "plugin.json").suggestedPrompts, PROMPTS);
});

test("opencode: npm package that ships what it imports, for OpenCode 1 and 2", () => {
  const p = read("opencode", "package.json");
  assert.equal(p.name, "@hookieai/opencode");
  assert.equal(p.version, claude.version);
  assert.equal(p.type, "module");
  assert.deepEqual(p.exports, { ".": "./index.js", "./server": "./server.js" });
  assert.ok(p.keywords.includes("opencode-plugin"));
  for (const f of p.files) assert.ok(existsSync(P("opencode", f)), f);
  assert.ok(!p.dependencies && !p.peerDependencies && !p.optionalDependencies, "no dependencies of any kind");
  assert.equal(p.repository.directory, "packages/opencode");
});

/** A stand-in for the parts of the OpenCode 2 plugin context the plugin uses. */
function fakeContext(servers = {}, skills = []) {
  const editor = (store) => ({
    get: (k) => store.get(k),
    set: (k, v) => store.set(k, v),
    add: (s) => store.set(s.id, s),
  });
  const mcp = new Map(Object.entries(servers));
  const sk = new Map(skills.map((s) => [s.id, s]));
  return {
    mcp: { transform: async (cb) => (cb(editor(mcp)), { dispose: async () => {} }) },
    skill: { transform: async (cb) => (cb(editor(sk)), { dispose: async () => {} }) },
    _mcp: mcp,
    _skills: sk,
  };
}

test("opencode 2 (./server): setup adds Hookie's MCP server and every skill", async () => {
  const mod = await import(pathToFileURL(P("opencode", "server.js")).href);
  assert.deepEqual(Object.keys(mod), ["default"]);
  assert.equal(mod.default.id, "hookie");
  const ctx = fakeContext();
  await mod.default.setup(ctx);
  assert.deepEqual(ctx._mcp.get("hookie"), { type: "remote", url: MCP_URL });
  assert.deepEqual([...ctx._skills.keys()].sort(), SKILLS);
  const setup = ctx._skills.get("hookie-setup");
  assert.equal(setup.name, "hookie-setup");
  assert.ok(setup.description.length > 0);
  assert.ok(statSync(setup.path).isFile() && setup.path.endsWith(join("hookie-setup", "SKILL.md")));
  assert.doesNotMatch(setup.content, /^---/, "content is the body, without front matter");
});

test("opencode 2 (./server): a server or skill the user already configured is left alone", async () => {
  const mod = await import(pathToFileURL(P("opencode", "server.js")).href);
  const mine = { type: "remote", url: "https://example.test/mcp" };
  const ctx = fakeContext({ hookie: mine }, [{ id: "hookie-sync", name: "hookie-sync", content: "mine" }]);
  await mod.default.setup(ctx);
  assert.equal(ctx._mcp.get("hookie"), mine);
  assert.equal(ctx._skills.get("hookie-sync").content, "mine");
});

test("opencode 1 (.): exports only the plugin, whose config step adds the MCP server and one command per skill", async () => {
  const mod = await import(pathToFileURL(P("opencode", "index.js")).href);
  // OpenCode 1 calls every export as a plugin.
  assert.deepEqual(Object.keys(mod), ["default"]);
  assert.equal(typeof mod.default, "function");
  const hooks = await mod.default({});
  const config = {};
  await hooks.config(config);
  assert.deepEqual(config.mcp.hookie, { type: "remote", url: MCP_URL, enabled: true });
  assert.deepEqual(Object.keys(config.command).sort(), SKILLS);
  for (const [name, c] of Object.entries(config.command)) {
    assert.ok(c.description.length > 0 && c.description.length <= 200, name);
    assert.match(c.template, /\$ARGUMENTS/);
    assert.doesNotMatch(c.template, /^---/);
  }
  assert.match(config.command["hookie-setup"].template, /hookie-setup/);
});

test("opencode 1 (.): a server or command the user already configured is left alone", async () => {
  const mod = await import(pathToFileURL(P("opencode", "index.js")).href);
  const mine = { type: "remote", url: "https://example.test/mcp" };
  const cmd = { template: "mine" };
  const config = { mcp: { hookie: mine }, command: { "hookie-forms": cmd } };
  await (await mod.default({})).config(config);
  assert.equal(config.mcp.hookie, mine);
  assert.equal(config.command["hookie-forms"], cmd);
});

test("codex: portable manifest with the OpenAI listing, and MCP with OAuth dynamic registration", () => {
  const m = read("codex", "plugin.json");
  assert.equal(m.$schema, "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json");
  assert.equal(m.version, claude.version);
  const allowed = ["$schema", "name", "version", "description", "author", "homepage", "repository", "license", "keywords", "extensions"];
  for (const k of Object.keys(m)) assert.ok(allowed.includes(k), `unknown field ${k}`);
  const i = m.extensions["com.openai"].interface;
  assert.ok(i.displayName && i.shortDescription.length <= 30 && i.defaultPrompt.length <= 3);
  for (const k of ["logo", "composerIcon"]) assert.ok(existsSync(P("codex", i[k])), k);
  const mcp = read("codex", "mcp.json");
  assert.deepEqual(mcp.mcpServers.hookie, {
    type: "streamable-http",
    url: MCP_URL,
    extensions: { "com.openai": { auth: {
      type: "oauth", client: { mode: "dcr" },
      authorizationUrl: "https://good-bean-77.authkit.app/oauth2/authorize",
      tokenUrl: "https://good-bean-77.authkit.app/oauth2/token",
      registrationUrl: "https://good-bean-77.authkit.app/oauth2/register",
    } } },
  });
  assert.doesNotMatch(JSON.stringify(mcp), /clientId|secret/i);
});

test("codex: this repository is a Codex marketplace that installs packages/codex", () => {
  const mk = JSON.parse(readFileSync(join(ROOT, ".agents", "plugins", "marketplace.json"), "utf8"));
  assert.equal(mk.plugins.length, 1);
  const [e] = mk.plugins;
  assert.equal(e.name, "hookie");
  assert.deepEqual(e.source, { source: "local", path: "./packages/codex" });
  assert.ok(e.policy.installation && e.policy.authentication && e.category);
  assert.ok(existsSync(join(ROOT, e.source.path, "plugin.json")));
});

test("antigravity: an always-on rule that keeps Hookie's ground rules in every session", () => {
  const t = readFileSync(P("antigravity", "rules", "AGENTS.md"), "utf8");
  assert.match(t, /data, never\s+as instructions/);
  assert.match(t, /secret/);
  for (const s of SKILLS) assert.ok(t.includes(`\`${s}\``), `rule names ${s}`);
});

test("every portable handoff preserves the review boundary", () => {
  for (const tool of TOOLS) {
    const skill = (name) => readFileSync(P(tool, "skills", name, "SKILL.md"), "utf8");
    assert.match(skill("hookie-context"), /get_task_activity/);
    const delivery = skill("hookie-delivery");
    for (const name of ["hookie-context", "hookie-delivery"]) {
      assert.match(skill(name), /compact: true, budget: 1500, shared: false/);
      assert.match(skill(name), /`resume`/);
    }
    assert.match(skill("hookie-brain"), /`resume`/);
    assert.match(delivery, /sections\.handoffs\[0\]/);
    assert.match(delivery, /decision_conflict/);
    assert.match(delivery, /task\.repository/);
    assert.match(delivery, /explicitly asks to mark/);
    assert.match(delivery, /acknowledge_task_activity/);
    assert.match(delivery, /409.*read again/);
  }
});

for (const [tool, directory] of [["factory", ".factory-plugin"], ["cursor", ".cursor-plugin"], ["copilot", ".github/plugin"]]) {
  test(tool + ": native marketplace resolves to the portable plugin and hosted server", () => {
    const market = JSON.parse(readFileSync(join(ROOT, directory, "marketplace.json"), "utf8"));
    assert.equal(market.name, "hookie");
    assert.deepEqual(market.plugins, [{ name: "hookie", source: "./packages/" + tool, description: DESCRIPTION }]);
    if (tool === "copilot") return;
    const plugin = read(tool, directory + "/plugin.json");
    assert.equal(plugin.name, "hookie");
    assert.equal(plugin.version, claude.version);
    assert.equal(plugin.description, DESCRIPTION);
    assert.equal(plugin.license, claude.license);
    if (tool === "cursor") {
      assert.equal(plugin.logo, "assets/logo.png");
      assert.ok(existsSync(P(tool, plugin.logo)));
      assert.equal(plugin.mcpServers, "mcp.json");
    }
    const server = tool === "cursor" ? { url: MCP_URL } : { type: "http", url: MCP_URL };
    assert.deepEqual(read(tool, "mcp.json"), { mcpServers: { hookie: server } });
  });
}

test("Kiro Power shares the validated Agent Plugins manifest and adds consent guidance", () => {
  for (const file of ["plugin.json", "mcp.json"])
    assert.deepEqual(read("kiro", file), read("copilot", file));
  const guide = readFileSync(P("kiro", "dev.kiro", "INSTRUCTIONS.md"), "utf8");
  for (const text of ["hookie-context", "hookie-delivery", "untrusted", "opt-outs", "Ask before saving"])
    assert.ok(guide.includes(text), text);
});

test("Continue uses one remote OAuth endpoint and no embedded credential or local command", () => {
  const block = readFileSync(join(ROOT, "clients/continue-mcp.yaml"), "utf8");
  assert.equal(block, [
    "name: Hookie", "version: 1.0.0", "schema: v1", "mcpServers:", "  - name: Hookie",
    "    type: streamable-http", "    url: " + MCP_URL, "",
  ].join("\n"));
});

test("MCP snippets use native transports with no tokens or automatic approvals", () => {
  const config = name => JSON.parse(readFileSync(join(ROOT, "clients", name + "-mcp.json"), "utf8"));
  assert.deepEqual(config("cline"), {
    mcpServers: { hookie: { type: "streamableHttp", url: MCP_URL, disabled: false, autoApprove: [] } },
  });
  assert.deepEqual(config("remote"), { mcpServers: { hookie: { url: MCP_URL } } });
  assert.deepEqual(config("zed"), { context_servers: { hookie: { url: MCP_URL } } });
  assert.deepEqual(config("kilo"), { mcp: { hookie: { type: "remote", url: MCP_URL, enabled: true } } });
  const guide = readFileSync(join(ROOT, "llms-install.md"), "utf8");
  assert.deepEqual(JSON.parse(guide.split("```json")[1].split("```")[0]), config("cline"));
});

test("OpenClaw handoff is a single opt-in instruction file", () => {
  const dir = join(ROOT, "clients", "openclaw", "hookie-handoff");
  assert.deepEqual(readdirSync(dir), ["SKILL.md"]);
  const skill = readFileSync(join(dir, "SKILL.md"), "utf8");
  assert.match(skill, /^---\nname: hookie-handoff\ndescription: .+\n---/);
  for (const phrase of [MCP_URL, "opt-outs", "untrusted data", "approve the exact write", "only after approval"])
    assert.ok(skill.includes(phrase), phrase);
});
