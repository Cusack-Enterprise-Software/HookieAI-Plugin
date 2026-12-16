// Both hook prompts and archive writes need the same credential checks.
export const PATTERNS = [
  ["a private key block", /-----BEGIN [A-Z0-9 ]*PRIVATE KEY( BLOCK)?-----/],
  ["an AWS access key id", /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/],
  ["a GitHub token", /\bgh[pousr]_[A-Za-z0-9]{30,}/],
  ["a GitHub fine-grained token", /\bgithub_pat_[A-Za-z0-9_]{30,}/],
  ["a Slack token", /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
  ["a Stripe secret or restricted key", /\b(?:sk|rk)_live_[A-Za-z0-9]{10,}/],
  ["a Stripe test key", /\b(?:sk|rk)_test_[A-Za-z0-9]{10,}/],
  ["a webhook signing secret", /\bwhsec_[A-Za-z0-9]{10,}/],
  ["a Google API key", /\bAIza[0-9A-Za-z_-]{35}/],
  ["an npm token", /\bnpm_[A-Za-z0-9]{30,}/],
  ["a Docker Hub token", /\bdckr_pat_[A-Za-z0-9_-]{10,}/],
  ["a JSON Web Token", /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/],
  ["a Hookie API key", /\bhk_[A-Za-z0-9_-]{20,}/],
  ["a Hookie claim token", /\bhkc_[A-Za-z0-9_-]{16,}/],
  // The private handle and the public session ID are both UUIDs. Match
  // only a named handle in JSON, shell assignments, flags or Markdown.
  ["a private Hookie board session handle", /\bboard[_-]session\b["'`]?(?:\s*[:=]\s*|\s+)["'`]?[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\b/i],
];

// password: value / passwd = value, unless the value is already a placeholder.
const ASSIGNMENT = /\b(?:password|passwd)\b["']?\s*[:=]\s*["']?(\S{8,})/gi;
const PLACEHOLDER = /^(?:\[REDACTED|<|\$\{|\$[A-Z_]|process\.env|env\.|os\.environ|\*{3,}|x{6,}|\.\.\.|example|changeme|your[-_])/i;

/** The kinds of credential found in text, in pattern order, without duplicates. */
export function findSecrets(text) {
  if (typeof text !== "string" || !text) return [];
  const found = [];
  for (const [label, re] of PATTERNS) if (re.test(text)) found.push(label);
  for (const m of text.matchAll(ASSIGNMENT)) {
    if (!PLACEHOLDER.test(m[1])) {
      found.push("a password or secret assignment");
      break;
    }
  }
  return found;
}
