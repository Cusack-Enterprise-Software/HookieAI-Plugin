import { test } from "node:test";
import assert from "node:assert/strict";
import { verifyCopilot, verifyDroid } from "../scripts/check-marketplaces.mjs";
import { ROOT, version } from "../scripts/portable.mjs";

test("Copilot requires one enabled native install and verifies disable and removal", () => {
  const builtin = { name: "browser-use", source: "builtin" };
  const item = { name: "hookie", source: "installed", enabled: true, version: version(), marketplace: "hookie" };
  const live = { ...item, source: "live", installedFrom: ROOT, rootPath: ROOT + "/packages/copilot" };
  verifyCopilot([live], true, true);
  assert.throws(() => verifyCopilot([{ ...live, rootPath: ROOT }], true, true));
  assert.throws(() => verifyCopilot([live], true));
  verifyCopilot([builtin, item], true);
  verifyCopilot([builtin, { ...item, enabled: false }], false);
  verifyCopilot([builtin], null);
  for (const bad of [{ enabled: false }, { source: "builtin" }, { name: "hookie-extra" }, { marketplace: "wrong" }, { version: "0.0.1" }])
    assert.throws(() => verifyCopilot([{ ...item, ...bad }], true));
  assert.throws(() => verifyCopilot([item, item], true));
  assert.throws(() => verifyCopilot([item], null));
});

test("Factory must enable the exact user plugin and revision then remove it", () => {
  const id = "hookie@HookieAI-Plugin";
  const revision = "1234567890ab".repeat(3) + "1234";
  const row = id + "  Enabled  user  " + revision.slice(0, 12);
  verifyDroid("PLUGIN STATUS SOURCE VERSION\n" + row, id, revision);
  verifyDroid("No plugins installed.", id, null);
  for (const bad of [row + "\n" + row, row.replace("Enabled", "Disabled"), row.replace("user", "project"), row + "a", row.replace("hookie@", "hookie2@")])
    assert.throws(() => verifyDroid(bad, id, revision));
  assert.throws(() => verifyDroid(row, id, null));
});
