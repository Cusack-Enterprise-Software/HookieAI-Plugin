import { spawnSync, execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const HOOKS = join(ROOT, "hooks");

/** A fresh temporary directory. */
export function tmp(prefix = "hookie-plugin-test-") {
  return mkdtempSync(join(tmpdir(), prefix));
}

/** A project directory, optionally linked to a Hookie project and optionally a git repo. */
export function makeProject({ linked = true, git = false } = {}) {
  const dir = tmp();
  if (linked) {
    mkdirSync(join(dir, ".hookie"), { recursive: true });
    writeFileSync(
      join(dir, ".hookie", "project.json"),
      JSON.stringify({
        project_id: "prj_test123",
        project_slug: "demo-project",
        workspace: "acme",
        console_url: "https://app.hookie.ai/#/project/prj_test123/overview",
      }),
    );
  }
  if (git) execFileSync("git", ["init", "-q"], { cwd: dir });
  return dir;
}

/** Run a hook script with a JSON object on stdin. */
export function runHook(script, input, { projectDir, stateDir, env = {} } = {}) {
  const res = spawnSync(process.execPath, [join(HOOKS, script)], {
    input: typeof input === "string" ? input : JSON.stringify(input),
    encoding: "utf8",
    env: {
      ...process.env,
      CLAUDE_PROJECT_DIR: projectDir ?? "",
      HOOKIE_PLUGIN_STATE_DIR: stateDir ?? tmp("hookie-plugin-state-"),
      HOOKIE_PLUGIN_STOP_CHECK: "",
      HOOKIE_PLUGIN_SECRET_GUARD: "",
      HOOKIE_PLUGIN_SESSION_CONTEXT: "",
      HOOKIE_PLUGIN_CAPTURE: "",
      HOOKIE_PLUGIN_TASK_CONTEXT: "",
      ...env,
    },
  });
  let json = null;
  try {
    json = res.stdout.trim() ? JSON.parse(res.stdout) : null;
  } catch {
    json = null;
  }
  return { code: res.status, stdout: res.stdout, stderr: res.stderr, json };
}

// Fake credentials are assembled at run time so the repository itself never
// holds a string that looks like a real secret.
export const fake = {
  aws: () => "AK" + "IA" + "QWERTYUIOPASDFGH",
  github: () => "gh" + "p_" + "a1B2c3D4e5".repeat(4),
  githubPat: () => "github" + "_pat_" + "11ABCDEFG0".repeat(4),
  slack: () => "xo" + "xb-" + "1234567890-abcdefghij",
  stripe: () => "sk" + "_live_" + "abcdefghij1234567890",
  google: () => "AI" + "za" + "SyA1234567890abcdefghijklmnopqrstuv",
  jwt: () => "ey" + "J" + "hbGciOiJIUzI1NiJ9" + ".ey" + "J" + "zdWIiOiIxMjM0NTY3ODkwIn0" + ".abcdefghijklmnopqrstuv",
  privateKey: () => "-----BEGIN " + "RSA PRIVATE" + " KEY-----\nMIIabc\n-----END " + "RSA PRIVATE" + " KEY-----",
  password: () => "pass" + "word: " + "hunter2hunter2",
  hookie: () => "h" + "k_" + "live0123456789abcdefghij",
};
