# agentic-context

This folder is the project's memory: what was debated, proposed and decided while it was built.
There is one folder per piece of work under `threads/`, and a decision log in
[`DECISIONS.md`](DECISIONS.md). If anything here disagrees with the code, the code is right.

## Keeping it up to date

Hookie keeps this folder first and git as the fallback. Agents record thread summaries and decisions
in Hookie, which writes them here; `/hookie:sync` (or `get_agentic_context`) puts Hookie's files in the
working tree to commit with the work, and edits made here by hand are read back into Hookie. Without
Hookie, edit the folder directly as below.

Every change that is worth remembering updates this folder in the same pull request:

1. Add `threads/NN-short-slug/summary.md` (next free number). Start with a `# Title` line, then
   `- **Thread:**` (issue, PR or conversation id), `- **Dates:**` and `- **Status:**`, then the
   sections **Ask**, **What shipped**, **Decisions** and **Open**. Follow-up work on the same topic
   updates that folder instead.
2. Add the folder's row to the table below and refresh **Open items**.
3. Add each new decision to [`DECISIONS.md`](DECISIONS.md) under its topic. Strike through a
   decision that is replaced and mark it **Superseded**; never delete it.
4. Never put a secret here. Write `[REDACTED: what it is]` instead, and `[customer]` for a customer's
   email address.

A change with nothing worth keeping (a typo, a dependency bump) may skip this.

## Threads

| # | Thread | Status | Summary |
|---|--------|--------|---------|

## Open items

- None yet.
