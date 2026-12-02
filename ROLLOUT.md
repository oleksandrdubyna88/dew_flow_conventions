# Rollout — one shared source for Claude Code and Codex

A consumer pins one checkout at `.agents/conventions`, keeps project-specific instructions
in `.agents/PROJECT.md` and `.agents/rules`, and uses the root adapters described in
[ENTRY.md](ENTRY.md). Host permissions and personal settings remain separate.

## Migrate an existing consumer

The reviewed commit is the one `release` points at — that is what promotion means:

```text
git ls-remote https://github.com/oleksandrdubyna88/dew_flow_conventions.git refs/heads/release
```

Run from a conventions checkout with `npm ci --ignore-scripts` completed:

```text
node tools/migrate-rules.mjs --repo <consumer> --conventions <source> --sha <approved-sha> --base origin/main --output <new-worktree> --branch feat/shared-rules
```

Default mode is read-only: it validates committed inputs, the selected SHA and instruction
links, then prints the exact path/hash plan. Repeat with `--apply` to create a new worktree.
The source checkout stays untouched, including unfinished changes. Existing outputs, extra
policy sources and host settings referencing the old mount require reconciliation.
The tool preserves the submodule URL/section, settings and unrelated code pins.

In the prepared worktree:

```text
npm ci --ignore-scripts --prefix .agents/conventions
node .agents/conventions/tools/rules.mjs check --repo .
node .agents/conventions/tools/rules.mjs explain --repo . --task inspect --file <planned-file>
node .agents/conventions/tools/rules.mjs read --repo . --task inspect --file <planned-file>
node .agents/conventions/tools/gate-snippet-check.mjs
```

Large reads require one `--only <id>` at a time, with the same scope. Check complete BEGIN/END
bodies and hashes. Actual SHA is compared with the staged gitlink; HEAD is reported separately.
Commit only the reported paths after reviewing the diff and running the consumer's checks.

The default rewrite allowlist is root README/POST_DEPLOY and `.github/workflows`. Add repeated
`--rewrite scripts/check.ps1` for specific tracked operational scripts under tools/scripts/deploy.
The report names remaining legacy references and dirty inputs; inspect those before approval.
Output must be outside both source checkouts. Review product
adapters separately; the tool does not rewrite product source code or historical research. Unscoped
local rules receive every supported task, including inspection. Scoped frontmatter is refused
until its applicability has an explicit mapping.

## Native agent smoke

Run against a disposable worktree, with Node 20+ and the installed vendor CLI:

```text
node tools/smoke-rules.mjs --repo <worktree> --agent claude --file src/Example.cs --file ui/Example.ts
node tools/smoke-rules.mjs --repo <worktree> --agent codex --cwd src --file src/Example.cs
```

`--task <task>` (default `inspect`) runs the smoke for another task, for a consumer whose required rules are selected for it; an unknown task is refused by the resolver, naming the legal ones. `--only <rule-id>` (repeatable) limits what the run must read to those ids, which the task must select: use it when the task selects a rule larger than what the host keeps of one output. The report records `task` and `only`; a complete read of any rule outside `--only` is listed in `readBeyondOnly` and leaves the run incomplete, and a direct read of an unnamed selected rule still shows in `observable.secondPathReads`.

Use `--cli <installed-executable-or-js-entry>` for a nondefault CLI installation. Windows shell
wrappers are refused; native executables and installed npm JavaScript entries are supported.
Use native Git worktrees for each OS: Windows absolute paths in a worktree's `.git` file are
not Linux paths. Create a separate Linux checkout/worktree for WSL; do not rewrite shared metadata.

Windows containment requires PowerShell 7 with local scripts permitted by existing policy;
the tool never changes execution policy. Linux uses a process group. Each cell has a
180-second deadline and an 8 MiB in-memory output cap (`INSPECT_TRACE_MAX_BYTES`; 256 KiB cut
every Claude run in dew_flow_creds_for_devs on 2026-11-10, one file's trace was 448,976 B; only the trace's hash and
size are kept). The prompt asks for `explain` once and then one `read --only <id>` per rule: Claude Code keeps only
a 2 KB preview of a Bash output over about 30 KB, so one whole read put no rule body into the trace. The Windows supervisor owns a kill-on-close
Job Object, so an exited direct child cannot strand its descendants.

The harness checks full canonical bodies in successful tool outputs (§ 7 part 1), records whether
ENTRY and PROJECT were read and whether any rule body came by a second path (`observable`, part 2), CLI completion and
unchanged Git HEAD/index/status plus instruction, selected rule, requested file and known host
setting content. Other file bodies are not hashed. Snapshots refuse more than 512 files,
1 MiB per source or 8 MiB total. A final model claim alone is insufficient. Successful source reads
still require review of the recorded final answer for behavioral compliance. Quota, denied
permissions, absent CLI and incomplete output are failures. No installs, login, account
switching or automatic retries occur.

Claude smoke is for trusted repositories: its auto-approved Bash commands are limited to
the chosen resolver's check/explain/read operations, alongside read/search tools. This is not
an OS sandbox and does not override inherited host permissions. Progress goes to stderr;
stdout remains the final JSON evidence.

Two fixed evidence slots per worktree live under Git metadata (`rules-smoke/latest-*.json`),
at most 32 KiB each plus atomic-write temporary files. A new run replaces that agent's previous
evidence. Full transcripts are not retained. Export reviewed evidence into `research/` when
it belongs in the durable rollout record. Global/managed instructions remain host inputs;
the harness cannot prove absence of all external policy or external effects.

## CI and fresh clone

```yaml
- uses: actions/checkout@v4
  with:
    submodules: true
- uses: actions/setup-node@v4
  with:
    node-version: 22
- run: git submodule update --init .agents/conventions
- run: npm ci --ignore-scripts --prefix .agents/conventions
- run: node .agents/conventions/tools/rules.mjs check --repo .
- run: node .agents/conventions/tools/plan-lifecycle.mjs
- run: node .agents/conventions/tools/gate-snippet-check.mjs
- run: node .agents/conventions/tools/build-flags-check.mjs
```

`build-flags-check` is safe to add everywhere: a repository with no C# in it passes without an
opinion, so the Rust and TypeScript consumers need no exception. In a .NET consumer it goes in with
that repository's root `Directory.Build.rsp` in the SAME commit, so the step is green the day it
lands rather than red until somebody follows up — see
[csharp/dotnet-build.md](csharp/dotnet-build.md).

Keep existing HTTP/post-deploy and pin-freshness checks. Pin freshness compares each committed
pin with the tip of **the ref it tracks**: the shared rules track `release` (declare it as
`branch = release` under that submodule's section in `.gitmodules`), and a code pin tracks its own
default branch. An older pin is no longer "intentional but unrecorded" — it is a pin behind
`release`, and it is red. Do not silently update code dependencies to make a rules migration pass.
A fresh clone needs the same initialization/install before either agent loads rules.
The public conventions URL must remain accessible to consumers.

## Recovery and later updates

An interrupted migration leaves the disposable output and an incomplete journal in Git
metadata (`rules-migration.json`), naming the original base. Inspect before retrying; the
tool never resets a caller checkout. Create a fresh output/branch from that recorded base,
retaining the incomplete output until its changes are accounted for.
If journal creation itself fails, the error still names the output, branch and original base;
preserve that output and use a fresh output/branch after inspection. Recovery never depends
on an unreadable or absent journal.

A published migration rolls back through a revert PR restoring the previous gitlink,
adapters and paths together. In a disposable clone, deinitialize the neutral submodule,
check out the recorded base, then initialize `.claude/rules/shared`; the integration test
performs this with a real Git submodule. Never use destructive recovery in a shared checkout.

For later updates run `git submodule update --remote <mount>`, run the checks, stage the gitlink
and open a bump pull request. `--remote` goes to `release` because `.gitmodules` says so. Never use
remote HEAD as a missing-instruction fallback.

A bump to the release that ships the marketplace step (`settings/hooks/lib/mods-marketplace.mjs`) changes the adapter files of
the consumer, not only the gitlink: copy `settings/hooks/ensure-user-guard.mjs` byte for byte to `.claude/hooks/ensure-user-guard.mjs`, and
`settings/hooks/lib/user-guard-install.mjs` and the new `settings/hooks/lib/mods-marketplace.mjs` byte for byte into
`.claude/hooks/lib/`, and **delete** the four retired libs
`.claude/hooks/lib/agent-models-{decide,read,swap,install}.mjs` (the reference no longer holds them, so only
`tools/adapter-check.mjs` finds one left: it names each as retired and exits 1). The consumer's own `.agents/conventions` no longer
carries the mod; nothing reads it from there.

One trap on an existing clone: `git submodule update --remote` reads `submodule.<name>.branch` from
**`.git/config` first**, and `git submodule sync` copies the url but NOT the branch. A clone made
before this rollout therefore keeps following the default branch while CI names `release`. Fix it
once per clone with `git config submodule.<name>.branch release`, or re-init the submodule.

Migrate the canary first. The canary gate is its migration PR and its adapter PR merged with green CI and
`adapter-check` passing (met 2026-09-11); the canary's behaviour acceptance is a closing-matrix item like every
consumer's and blocks no selection. After that gate there is no fixed consumer order: the owner may select any
consumer whose documented migration prerequisites are met (the tool's dry-run preflight passes on its committed base
— a clean git tree with the gitlink and tracked files unmodified, not a working loader — and the product references
the tool cannot rewrite are listed with their owner changes). A code-pin change is never part
of a migration — it needs its own justification, its own build and its own pull request. A loader refusing a
consumer's legacy mount triggers triage, not an automatic migration. The pinned-by rule in the README governs pin
bumps, not migration order (the shared-rules plan, re-review of 2026-11-09).

## Automatic pin updates

Dependabot opens the bump PR; a workflow merges it when a guard and the consumer's own CI agree. A consumer adds
this once, from [tools/templates/](tools/templates/):

1. `conventions-dependabot.yml` — merge its `updates:` entry into `.github/dependabot.yml`. The `gitsubmodule`
   ecosystem follows `branch = release` in `.gitmodules`, daily, for `.agents/conventions` only. Its `cooldown`
   `exclude` keeps the mount out of Dependabot's default 3-day wait, so the bump PR comes with the next daily run.
2. `conventions-autobump.yml` — copy once to `.github/workflows/`. It is a stub: one job `autobump` that calls the
   reusable workflow [.github/workflows/conventions-autobump.yml](.github/workflows/conventions-autobump.yml) of this
   repository at `@release`. The logic therefore follows `release`, and a fix reaches every consumer with the next
   promotion. The stub runs on every PR so that its check can be required. The reusable workflow's inner job is
   `decide`, so GitHub shows the check as `autobump / decide`. Its first step asks "is this a conventions bump?": the PR
   author is `dependabot[bot]`, the head branch starts with `dependabot/submodules/`, and the PR's own diff includes
   the mount. Any other PR — a person's, or a NuGet, npm, Cargo or Actions bump from the same bot — gets "not a
   conventions bump — nothing to decide" and a pass, and its auto-merge is not touched. For a conventions bump the
   workflow first switches auto-merge off, then runs [tools/pin-bump-guard.mjs](tools/pin-bump-guard.mjs), and only on a
   pass runs `gh pr merge --auto --squash`. A guard "no", or any error while gathering the facts, fails the job: a
   visible red check, auto-merge off. The guard allows only: author `dependabot[bot]`; a PR diff of exactly the mount;
   a gitlink on both sides; the new pin equal to the current `release` tip; a forward move from the pin the base branch
   holds now. The workflow fetches the guard from the `release` tip, never from the PR's own pin. A consumer that already
   copied the older self-contained template replaces it with the stub, and — if it already required the old `autobump`
   check — changes that required check to `autobump / decide` while the replacing PR is open, before merging it.
3. `conventions-pin-schedule.yml` — copy to `.github/workflows/`. A weekly (and manual) strict `pin-check`.
4. Ordinary PR CI runs `node .agents/conventions/tools/pin-check.mjs --warn`: a lagging pin is reported, and only the
   scheduled run fails on it.
5. Repository settings, all three: (a) branch protection requires the check `autobump / decide`; (b)
   "Allow auto-merge" is on; (c) branch protection requires the consumer's other CI checks. Without (c) GitHub merges at
   once; with (c) a red CI never merges.

A release that moves while a bump waits is fine: the waiting PR is still a forward move to a reviewed release, and
Dependabot's next run brings the newer one.

A person is still needed when a bump's CI is red — for example a hook copy that `adapter-check` finds out of date, or
a test that reads rule text. The rule author fixes that bump PR; the guard never merges around a red check.
