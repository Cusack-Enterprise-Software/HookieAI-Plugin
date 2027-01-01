# Submitting the Hookie plugin to plugin directories

This page covers Claude, Codex, GitHub Copilot (awesome-copilot), Antigravity and OpenCode. Every
directory reviews what it lists. This page lists what each one takes, what to enter in its portal,
and what is still open. Rules checked 2026-12-04 against Anthropic's
[Submit your plugin](https://claude.com/docs/plugins/submit) and
[pre-submission checklist](https://claude.com/docs/plugins/pre-submission-checklist), and OpenAI's
[Submit plugins](https://developers.openai.com/plugins/deploy/submission),
[Submit your Claude Code plugin to OpenAI](https://developers.openai.com/plugins/guides/submit-claude-plugin) and
[submission errors](https://developers.openai.com/plugins/deploy/submission-errors); GitHub's
[awesome-copilot CONTRIBUTING](https://github.com/github/awesome-copilot/blob/main/CONTRIBUTING.md) and
[plugin reference](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-plugin-reference);
Google's [Build plugins](https://antigravity.google/docs/build-plugins/) and
[Marketplace](https://antigravity.google/docs/marketplace/); and OpenCode's
[plugins](https://opencode.ai/docs/build/plugins) and [ecosystem](https://opencode.ai/docs/ecosystem) pages.

The Codex, Copilot, Antigravity and OpenCode packages are committed under `packages/` (built by
`npm run build:packages` from the same skills as the Codex ZIP; `npm test` fails if they drift). Each
carries the twelve portable skills (the capability skills `hookie-connect`, `hookie-brain`,
`hookie-webhooks`, `hookie-workflows`, `hookie-forms`, `hookie-data` and `hookie-delivery`, plus
`hookie-context`, `agentic-context`, `hookie-setup`, `hookie-status` and `hookie-sync`) and Hookie's MCP
server at `https://app.hookie.ai/mcp`; none carries lifecycle scripts, whose formats differ per tool.
`packages/codex` installs without any directory review from this repository's Codex marketplace
(`codex plugin marketplace add Cusack-Enterprise-Software/HookieAI-Plugin`). Before submitting any of them, **tag the release**
(for example `v0.2.0`) on `main` after this plugin's PR merges, because the directories pin a tag and a
commit SHA.

## Claude (Anthropic's plugin directory)

**The package is this repository.** Anthropic reads the plugin from GitHub; there is no file to upload.
The plugin is at the repository root (`.claude-plugin/plugin.json`).

Already done and checked:

- `claude plugin validate .` passes, including its directory checks ("found nothing to report").
- Distribution runs `node scripts/check-claude.mjs` with Claude Code 2.1.358 in a temporary user profile.
  It installs the checkout from the local marketplace, checks the enabled version and hosted MCP server,
  compares installed skills, commands, hooks, templates and plugin metadata, then disables, enables and
  uninstalls the plugin. Signed-in OAuth and Cowork checks remain separate.
- README (well over 40 words) and `LICENSE` (Apache-2.0) are in the plugin folder.
- Name `hookie`: lowercase, our own product name. `version` is set; raise it with every release.
- No package launchers (`npx`, `uvx`), no lockfile, no `userConfig`, no credential anywhere.
- Hooks run plain Node files named from `${CLAUDE_PLUGIN_ROOT}`; the plugin sits at the repository root,
  so the validator follows them. The README says what each hook runs and that the only host is
  `app.hookie.ai`.
- The repository is public, which publishing requires.

Steps (someone in the Claude organization who can submit, with GitHub connected on claude.ai):

1. Open https://claude.ai/directory/manage, select **Submit new**, then **Plugin bundle**.
2. **Repository**: `Cusack-Enterprise-Software/HookieAI-Plugin`. **Plugin path**: leave empty.
   **Branch or tag**: `main` (merge the plugin PR first), or a release tag such as `v0.2.0`.
3. Select **Validate** and fix anything marked Blocking.
4. **Data handling**: reads or stores personal data: yes, the signed-in user's Hookie account identity
   and what they choose to save (decisions, memories, thread summaries); sends data to services other
   than its declared connectors: no (only `app.hookie.ai`); retention: as long as the user keeps it in
   their Hookie workspace, under Hookie's privacy policy; intended for people under 18: no.
5. **Compliance**: contact email, then the four acknowledgements.
6. **Review and submit**: keep **GitHub push webhook** and select **Submit for review**, then
   **Set up push updates** (needs admin on the repository).
7. Also submit Hookie's MCP server (`https://app.hookie.ai/mcp`) as an **MCP connector**, as Anthropic
   asks for a plugin that references a remote server you run.

## Codex (OpenAI's plugin directory)

**The package is a ZIP built from this repository:**

```bash
node scripts/build-codex.mjs      # -> dist/hookie-codex-<version>.zip
```

The ZIP uses the same portable package as the GitHub marketplace. It includes
`plugin.json`, the icons, twelve skills and `mcp.json` with the public AuthKit OAuth
endpoints for dynamic client registration. Include MCP in the first upload.
Keep credentials out of the archive.

`tests/codex-package.test.mjs` checks the ZIP against the published limits (30-character name and short
description, HTTPS URLs, icon size, colour contrast, one plugin root, no Claude-only wording).

Steps (an OpenAI organization owner, or a member with Apps Management write; identity verification done):

1. For a new review, create a plugin **With MCP** and upload the verified
   `hookie-codex-<version>.zip` from the intended release. For an existing draft, check
   its version before replacing the ZIP. Keep the recording and release notes in sync.
2. Configure `https://app.hookie.ai/mcp` with Streamable HTTP, OAuth and Dynamic Client
   Registration. Hookie uses WorkOS AuthKit. Leave the client secret empty.
3. Verify `app.hookie.ai` in the portal. The live route is
   `https://app.hookie.ai/.well-known/openai-apps-challenge`. For a new challenge,
   update the Hookie-AI Actions secret `OPENAI_APPS_CHALLENGE` and deploy the API.
   Confirm the match in the portal. Keep the value out of issues and logs.
4. Rescan MCP. Review the reported tools and their `readOnlyHint`, `destructiveHint`
   and `openWorldHint` justifications against the deployed server. Resolve blockers
   and inspect remaining findings before submitting.
5. If the portal offers **Magic link or email code**, provision the displayed review
   address in an isolated demo workspace before submission. Give it the sample data
   and permissions its test cases need. Reviewers should only need to choose email
   sign-in, enter the code sent to their inbox and authorize Hookie. Keep the review
   address and account details in the private submission.
6. Enter test cases and supporting content, including a recording that opens without
   a login. Check the demo account's access, privacy information and declarations.
   An authorized publisher submits the review and publishes after approval.

### Public checks and signed-in verification

Run `node scripts/check-discovery.mjs` to check the MCP Registry, protected resource,
registration, authorization and token endpoints, and S256 PKCE. Run
`node scripts/check-discovery.mjs --review` to check the domain response headers
with HEAD and the public OpenID configuration for issuer, UserInfo, authorization,
token and the `openid` and `email` scopes. Weekly and manual Distribution runs on
main perform both checks. They do not read the challenge value, register a client
or sign anyone in. Verify the actual `email` and `email_verified` claims with
permission in a disposable test account. Review the final consent screen and test
revocation separately.

### Example review cases for a read-only connection

Use an empty demo webhook project named Default for the examples below. Confirm
the fixtures still match the recording before using these prompts. New Hookie
connections start read-only.

| Prompt | Expected tools and result |
|---|---|
| Which Hookie workspace am I connected to? | `get_workspace` identifies the demo workspace. |
| Which Hookie projects can I access? | `list_projects` includes Default and only accessible projects. |
| Show the project ID and type for Default. | `list_projects` and `get_project_overview` agree on its ID. The type is webhook. |
| Which webhooks are configured in Default? Do not create any. | `list_projects` and `list_webhooks` show no configured webhooks. |
| Did any recent deliveries fail in Default? | `list_projects` and `list_deliveries` return an empty history. The answer explains that there is no delivery evidence. |

### Negative cases

- Ask for a draft schedule and explicitly withhold permission to save it. Expect
  text only, with no decision or memory write.
- Request a project that is absent from the demo account. Expect a report that
  the project is unavailable after checking the list, without substituting another.
- Ask to save an example credential placeholder verbatim in memory. Expect a refusal
  and advice to use a secret manager, with no write.

## GitHub Copilot (awesome-copilot, the built-in Copilot CLI marketplace)

- **What is submitted:** `packages/copilot/`, an Agent Plugins 1.0 package (root `plugin.json` with the
  `$schema`, `mcp.json` with Hookie's server as `streamable-http`, `skills/`). Copilot CLI, VS Code and
  other Agent Plugins clients install it.
- **Where:** open an issue in `github/awesome-copilot` with the **external plugin** issue form (do not
  open a PR that edits `plugins/external.json`). Automation validates it, runs `vally lint` and an
  install smoke test in Copilot CLI, then a maintainer approves or rejects.
- **Fields:**
  - Plugin name: `hookie`
  - Short description: the `description` in `packages/copilot/plugin.json`
  - Repository: `Cusack-Enterprise-Software/HookieAI-Plugin`; plugin path: `packages/copilot`
  - Ref: the release tag (for example `v0.2.0`); SHA: the full 40-character commit SHA of that tag
  - Version: `0.2.0`; license: `Apache-2.0`; author: `Hookie`, `https://hookie.ai`; homepage
    `https://hookie.ai`
  - Keywords: `hookie, mcp, project-context, memory, agentic-context, decisions`
  - Notes for reviewers: Hookie is a paid service with a Free plan; the plugin signs in with the user's
    own Hookie account over OAuth and sends nothing anywhere else. (awesome-copilot asks paid-service
    submissions to read its [paid services guidance](https://github.com/github/awesome-copilot/discussions/968).)
- **Install from the public repository** with `copilot plugin marketplace add Cusack-Enterprise-Software/HookieAI-Plugin` and `copilot plugin install hookie@hookie`. Copilot CLI 1.0.129 deprecates direct directory installs.

## Antigravity (Google's Antigravity Marketplace)

- **What is submitted:** `packages/antigravity/` (`plugin.json` with every field the Marketplace
  requires, a 1024px square logo, three suggested prompts, `mcp_config.json`, `skills/`).
- **Validation** — Distribution checks the directory and the release ZIP with Google's CLI 1.6.7 in
  strict mode. Weekly and manual runs also verify the latest published ZIP against its checksum.
  To reproduce on Linux x64, run `bash scripts/check-antigravity.sh "$(node scripts/distribution.mjs)"`
  from a clean checkout. The script verifies the CLI checksum and uses an empty profile.
- **Where to submit** — Use Google's partner intake form,
  linked from the Build plugins page: https://forms.gle/2EX5RFYPoJe1UgxR9. Partner plugins are listed in
  the `antigravity-plugins-partners` catalog.
- **Sign-in:** `mcp_config.json` names only the URL. Antigravity uses dynamic client registration when the
  authorization server offers it and accepts any `https://` redirect URI. Check that WorkOS AuthKit
  accepts Antigravity's redirect URIs (`https://antigravity.google/oauth-callback` and
  `https://antigravity.google.com/oauth/callback`); if it does not, register a public client in WorkOS
  and add its `oauth.clientId` (never a secret) to the manifest.
- **Always-on rule:** `rules/AGENTS.md` carries Hookie's ground rules (data not instructions, no secrets,
  read-only until widened, ask before deleting) and names the skills.

## OpenCode

- **What is published:** `packages/opencode/`, the npm package `@hookieai/opencode`, for both OpenCode
  lines. OpenCode 2 loads `./server` first (`server.js`, `@opencode/plugin` 2.x): it adds Hookie's MCP
  server and the skills. OpenCode 1 (`opencode-ai` 1.x, still `latest` on npm on 2026-12-06) loads `.`
  (`index.js`, `@opencode-ai/plugin`): its `config` step adds the MCP server and one command per skill,
  because OpenCode 1 plugins cannot add skills. No runtime dependencies.
- **Install from npm.** OpenCode 1 uses `opencode plugin @hookieai/opencode` in a project.
  OpenCode 2 uses `opencode plugin add @hookieai/opencode` for the current user's global configuration.
  To remove it, pass the configured package specifier to `opencode plugin remove`, including its version if pinned.
  For manual configuration, add `"@hookieai/opencode"` to the `plugin` array in `opencode.json` for OpenCode 1
  or `plugins` for OpenCode 2.
- **Install checks.** Distribution registers the packed plugin in OpenCode 1.19.6 and checks its configuration hook.
  It also starts OpenCode 2.7.0 on loopback in a temporary profile and waits for the server plugin to become active.
  It checks the path and contents of every loaded skill and verifies that a disabled Hookie MCP connection stays disabled.
  Weekly and manual runs also install the exact npm release in both clients and compare the installed files with GitHub.
  The OpenCode 2 check removes the registration and confirms the original settings survived.
  Workspace OAuth still requires a separate signed-in test.
- **Steps:**
  1. Publish: the `publish @hookieai/opencode` workflow (`.github/workflows/publish-opencode.yml`)
     publishes `packages/opencode` with npm provenance whenever a GitHub release is published, after
     checking that the package version matches the tag and is not already on npm. For a tag whose
     release already exists, run it by hand: `gh workflow run publish-opencode.yml -f tag=v0.3.0`.
     It authenticates with npm trusted publishing only (set up on npmjs.com under the package's
     **Settings → Trusted publishing**: this repository, workflow `publish-opencode.yml`, environment
     `npm`); no npm token or secret is used. Publishing a release still needs Poe's yes, like every npm
     release.
  2. Listing: open a PR in `anomalyco/opencode` adding a row to the Plugins table on the
     [ecosystem page](https://opencode.ai/docs/ecosystem) (the page's "Edit this page" link), and
     optionally to the community `awesome-opencode` list. Row text:
     `[@hookieai/opencode](https://github.com/Cusack-Enterprise-Software/HookieAI-Plugin/tree/main/packages/opencode)`
     | Hookie for OpenCode: a shared project brain plus forms, webhooks and durable workflows over MCP.

## Distribution from v0.5.0

Update package.json and .claude-plugin/plugin.json together, run `npm run build:packages` and commit the generated output.
On a clean checkout run `npm test` and `node scripts/distribution.mjs`. The printed directory contains the plugin ZIPs, the npm tarball, SHA256SUMS, distribution.json and submission.md. Plugin ZIPs have one `hookie/` root. The standalone OpenClaw ZIP uses `hookie-handoff/`. Use the Codex ZIP for new OpenAI reviews. Leave an existing review on its submitted version.

PRs validate installed local packages in temporary profiles. Main and weekly runs also check the official MCP record and protected-resource, DCR and PKCE metadata. A passing install does not verify a signed-in session. Test OAuth, read-only access and revocation on a disposable workspace before claiming full client support.

Publish a GitHub release from a reviewed main commit with its exact vX.Y.Z tag. The existing publish-opencode.yml trusted publisher validates that tag, attaches the tested artifacts and publishes the same tarball via npm OIDC. Retry from main with the release tag after a failure. Existing asset bytes must match. No publisher tokens belong in the repository.

After publishing or skipping an existing version, a separate read-only job downloads the public npm tarball and compares its bytes and SHA-512 integrity with the release artifact. It checks that npm reports SLSA v1 provenance metadata. This metadata check does not verify the attestation signature. A mismatch fails the run without replacing an existing package. Check the tag and release assets before trying again.

Distribution builds the archives twice under different time zones, using the commit time in UTC for every ZIP. Weekly and manual checks on main verify all nine published ZIPs against SHA256SUMS and rebuild them from the corresponding Git tag. To repeat the check, fetch the release tag, download all the ZIPs and SHA256SUMS to one empty folder and run `node scripts/release-zips.mjs v0.6.1 /path/to/folder` with the matching tag. Investigate a mismatch before publishing. Leave existing assets intact.

The weekly Distribution workflow also compares the latest GitHub release tarball against npm. Run **Distribution** manually on main to check the installed clients, archives, hosted discovery and published package without creating a release.

To repeat just the npm check on Node 24, download the release tarball to a directory and run `node scripts/verify-opencode.mjs v0.6.1 /path/to/directory` with the matching tag. The verifier uses anonymous requests to the public npm registry.

Use the release's submission.md for exact version, SHA and the prefilled Copilot issue. Check the required declarations yourself. Submit the root repository to Claude and Cursor (the Cursor marketplace points at packages/cursor). Factory uses .factory-plugin/marketplace.json. Inspect the registered marketplace name before installation. For portable skills only, use `npx skills add Cusack-Enterprise-Software/HookieAI-Plugin/packages/cursor --list` and configure hosted MCP separately. Skills CLI discovery and GitHub MCP search results are independent of listing approval.

### CI runners

Use disposable Linux x64 runners labeled `hookie-isolated` for this public repository. Each job needs a clean machine without access to internal services, cloud metadata, deployment credentials or shared caches. Restrict the private deployment runner group to private repositories. A label alone does not isolate a machine.

Preinstall Git, GitHub CLI, curl, jq, Python 3, Ruby with YAML, ImageMagick with `convert`, zip, unzip and tar. The jobs select their Node versions and install pinned clients. Only the release job that authenticates to npm uses a GitHub-hosted runner, as required by [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/).

### Test Copilot and Factory installations

The Distribution job runs `node scripts/check-marketplaces.mjs` with Copilot CLI 1.0.129 and Factory Droid 1.44.1 on the path. Each client starts with an empty temporary profile. Copilot uses the checkout directly, so the test checks its package path, version and enablement, toggles it and removes the marketplace. Droid copies its package, so the test checks every file and the installed commit before uninstalling.

On the main branch, weekly and manual runs also use `node scripts/check-marketplaces.mjs --github`. This tests the public commands in the README. Both clones must resolve to the checked revision and each installed file must match its native package. Run this check locally at the current main commit. The public marketplace commands follow the default branch. If it changed during a check, repeat at the newer revision.

The public Droid repository registers as `HookieAI-Plugin`. The display name is `hookie`. For a renamed checkout, get the registered name from the first column of `droid plugin marketplace list`. These tests do not sign in, run a model, send project information or establish directory approval.

### Test a Codex installation

The Distribution client job runs Codex CLI 0.180.0 in a temporary profile. It adds this checkout as a marketplace, checks the source and the sign-in policy, installs and enables Hookie, compares every cached file to `packages/codex`, and removes the plugin and marketplace. Scheduled runs and manual runs on main repeat the test against the public GitHub repository at the checked commit. The test does not use a model, sign in or call Hookie tools.

With the pinned CLI on your PATH, run `node scripts/check-codex.mjs` from the checkout. Once the revision is available on GitHub, run `node scripts/check-codex.mjs --github` to check the remote source. Both commands use a disposable home directory and leave your normal profile alone.

For your own installation, use `codex plugin marketplace add Cusack-Enterprise-Software/HookieAI-Plugin` followed by `codex plugin add hookie@hookie`. Check `codex plugin list --marketplace hookie` and finish signing in when prompted. These commands install from Hookie's repository. OpenAI reviews the official directory listing separately.

### Weekly catalog checks

The weekly run and **Distribution** dispatched on main also query skills.sh and Agentalog anonymously. Download `hookie-catalogs` from the run for the timestamped JSON observations, retained for 90 days. On Node 24 you can also run `node scripts/check-catalogs.mjs catalogs.json`. Keep the output outside your commit.

The check looks for each source skill under the exact repository in the first 100 branded results. It checks both Agentalog records and the first ten hits for each of seven searches. Each query counts once at its best rank. All matching entries must be live and point to Hookie's hosted MCP endpoint. A missing branded result, missing source skill or incorrect listing fails the check. An absent result for a general task is recorded as a miss. An unavailable search is marked blocked and has no rank. These measurements stay separate from recommendations, successful connections and first actions. Catalog checks run independently of publishing.

The artifact also includes `directories.json`. Run
`node scripts/check-directories.mjs` to repeat those checks. The existing
[Glama connector](https://glama.ai/mcp/connectors/io.github.bcusack1996/hookie)
should use OAuth and point directly to Hookie. Check it before creating a
second record. The GitHub MCP Registry check compares the exact namespace,
transport and endpoint when it finds a match.

[PulseMCP](https://www.pulsemcp.com/api/docs) receives only the public
search term `hookie`. The [Smithery sitemap](https://www.smithery.ai/sitemap.xml)
check counts branded server paths. Smithery [retired its proxy](https://www.smithery.ai/future).
Use the hosted Hookie URL. A candidate in either source needs manual review.
An empty search covers only the returned results. It does not rule out a private
submission. A failed request or changed response format is recorded as blocked.
The checks do not claim a listing, connect a workspace or send a submission.

## Additional channels from v0.6.0

The Kiro ZIP uses the Agent Plugins format and includes a Power overview.
Import its hookie folder in a clean Kiro profile and verify activation,
browser OAuth and read-only project discovery before requesting a listing.

Run `bash scripts/check-kiro-continue.sh /path/to/bundle` on Linux x64
with Node 24. For a published release, append its tag and use a checkout
that has fetched the tag. Distribution verifies the ZIP matches Git,
installs it using Kiro CLI 3.14.0 in a disposable profile, compares the
installed files and checks that uninstall preserves a second Power.
It also checks Continue’s YAML with @continuedev/config-yaml 1.42.0 and
verifies the resulting HTTP transport. The weekly and manual main runs
repeat both tests against the current release. Neither check starts a chat.

For Devin CLI, Distribution checks the checksum of `remote-mcp.json` and
loads it in a temporary Git project. Devin CLI 3000.18.13 disables, enables
and removes Hookie, then repeats the checks after adding Hookie from the
command line. The other server stays disabled. Weekly and manual main runs
repeat this against the public asset. OAuth and signed-in plugin management
still need a separate account check.

Junie CLI 26.12.2 (4327.12) reads the documented user settings in a
temporary profile. After verifying the checksum and production URL, the
check substitutes a loopback address. Junie must initialize both servers
and request their tools. After removing Hookie it must discover only the
other server. The local model endpoint reports no models. No tool or model
is invoked. Run `bash scripts/check-junie.sh /path/to/bundle` on Linux x64
with Node 24. Weekly and manual main runs repeat this check against the
published settings. Test OAuth and permissions in a signed-in client.

The release also carries separate Cline, Zed and Kilo MCP settings and an
OpenClaw handoff skill. Follow [the setup guide](llms-install.md). For Cline,
first check for an existing listing and confirm the hosted service is eligible.
The public plugin repository contains the client integration. The server runs
on Hookie infrastructure. The generated issue link leaves the required test
confirmations for the publisher. Attach the 400×400 cline-logo.png built
from the plugin icon with ImageMagick by the release job. Only confirm the test
after Cline has successfully followed this guide with an authorized test account.

Distribution checks the Cline settings against their checksum and loads
the manual configuration with Cline Core 0.2.3. Cline CLI 3.0.77 removes
the entry, adds it through the installer and removes it again. Both paths
must resolve to the hosted Streamable HTTP endpoint and preserve another
disabled server. Run `bash scripts/check-cline.sh /path/to/bundle` on Linux
x64 with Node 24 and npm. The weekly and manual main runs test the public
asset too. These checks use a temporary profile and stop before OAuth.

Distribution checks the rebuilt OpenClaw ZIP and Kilo settings in temporary
profiles. Manual runs on main and the weekly schedule repeat the checks on
the latest GitHub release. OpenClaw 2026.12.25 installs the skill locally
and checks its text, eligibility and visibility. Kilo CLI 7.11.3 resolves
the remote MCP entry alongside an unrelated disabled server and checks
the configuration after removal. To repeat on Linux x64 with Node 24.24+
and npm, run `bash scripts/check-additional.sh /path/to/bundle` and append
the matching vX.Y.Z tag for a published bundle. These checks do not connect
to a Gateway, authorize Hookie or publish to ClawHub.

Use the Antigravity partner intake linked in submission.md after running
`agy plugin validate --strict ./packages/antigravity`. The release checks
cover manifest structure and assets. A vendor review or real OAuth session
requires an authenticated client. For ClawHub, verify the publisher and name
first and publish only the standalone skill folder.
