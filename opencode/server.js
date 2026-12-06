// Hookie for OpenCode 2 (@opencode/plugin): OpenCode 2 loads `<package>/server` first.
// Adds Hookie's remote MCP server and the bundled Hookie skills to every session.
//
// The MCP server is the one network endpoint, and OpenCode runs its OAuth sign-in with the
// user's own Hookie account. Nothing here asks for, stores or sends a token. A server or skill
// the user already configured under the same name is left as it is.

import { MCP_NAME, MCP_URL, readSkills } from "./lib.js";

/** @type {import("@opencode/plugin").Plugin.Plugin} */
const plugin = {
  id: "hookie",
  async setup(ctx) {
    // Transforms must be synchronous: read the skills before registering them.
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
