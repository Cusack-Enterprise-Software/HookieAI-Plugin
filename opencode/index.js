// Hookie for OpenCode: a server plugin (OpenCode 2, @opencode/plugin) that adds
// Hookie's remote MCP server and the portable Hookie skills to every session.
//
// It reads only the SKILL.md files bundled beside it and registers them; the
// MCP server is the one network endpoint, and OpenCode runs its OAuth sign-in
// with the user's own Hookie account. Nothing here asks for, stores or sends a
// token. A server or skill the user already configured under the same name is
// left as it is.

import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const MCP_NAME = "hookie";
export const MCP_URL = "https://app.hookie.ai/mcp";
const HERE = dirname(fileURLToPath(import.meta.url));

/**
 * Front matter field of a SKILL.md, or undefined.
 * @param {string} frontMatter
 * @param {string} key
 */
function field(frontMatter, key) {
  const m = new RegExp(`^${key}:[ \\t]*(.+)$`, "m").exec(frontMatter);
  return m ? m[1].trim().replace(/^(["'])(.*)\1$/, "$2") : undefined;
}

/**
 * The bundled skills, as OpenCode skill entries.
 * @param {string} [dir]
 */
export function readSkills(dir = join(HERE, "skills")) {
  return readdirSync(dir)
    .filter((n) => statSync(join(dir, n)).isDirectory())
    .sort()
    .map((name) => {
      const path = join(dir, name, "SKILL.md");
      const text = readFileSync(path, "utf8");
      const m = /^---\n([\s\S]*?)\n---\n?/.exec(text);
      if (!m || field(m[1], "name") !== name) throw new Error(`${name}/SKILL.md: front matter name must be ${name}`);
      const description = field(m[1], "description");
      if (!description) throw new Error(`${name}/SKILL.md: no description`);
      return { id: name, name, description, path, content: text.slice(m[0].length).trimStart() };
    });
}

/** @type {import("@opencode/plugin").Plugin.Plugin} */
const plugin = {
  id: "hookie",
  async setup(ctx) {
    const skills = readSkills();
    await ctx.mcp.transform((mcp) => {
      if (!mcp.get(MCP_NAME)) mcp.set(MCP_NAME, /** @type {any} */ ({ type: "remote", url: MCP_URL }));
    });
    await ctx.skill.transform((editor) => {
      for (const s of skills) if (!editor.get(s.id)) editor.add(/** @type {any} */ (s));
    });
  },
};

export default plugin;
