// Shared by the OpenCode 1 plugin (index.js) and the OpenCode 2 plugin (server.js).
// It reads only the SKILL.md files bundled beside it; nothing here makes a network call.

import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const MCP_NAME = "hookie";
export const MCP_URL = "https://app.hookie.ai/mcp";
export const HERE = dirname(fileURLToPath(import.meta.url));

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
 * The bundled skills: id and name (the folder), description, the SKILL.md path and its body.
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
