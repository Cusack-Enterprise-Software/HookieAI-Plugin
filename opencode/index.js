// Hookie for OpenCode 1 (@opencode-ai/plugin). OpenCode 2 loads ./server.js instead.
//
// OpenCode 1 plugins cannot add skills, so each bundled Hookie skill becomes a command
// (/hookie-brain, /hookie-forms, ...) and the `config` step adds Hookie's remote MCP server.
// OpenCode runs the OAuth sign-in with the user's own Hookie account (`opencode mcp auth hookie`).
// Nothing here asks for, stores or sends a token, and a server or command the user already
// configured under the same name is left as it is.
//
// OpenCode 1 calls every export of this module as a plugin, so it exports the plugin only.

import { dirname } from "node:path";
import { MCP_NAME, MCP_URL, readSkills } from "./lib.js";

/** @type {import("@opencode-ai/plugin").Plugin} */
export default async function hookie() {
  const skills = readSkills();
  return {
    async config(config) {
      const c = /** @type {any} */ (config);
      c.mcp ??= {};
      if (!c.mcp[MCP_NAME]) c.mcp[MCP_NAME] = { type: "remote", url: MCP_URL, enabled: true };
      c.command ??= {};
      for (const s of skills) {
        if (c.command[s.name]) continue;
        c.command[s.name] = {
          description: s.description.length > 200 ? `${s.description.slice(0, 197)}...` : s.description,
          template: `${s.content}\n\nThe files this refers to (scripts/, templates/) are in ${dirname(s.path)}.\n\n$ARGUMENTS\n`,
        };
      }
    },
  };
}
