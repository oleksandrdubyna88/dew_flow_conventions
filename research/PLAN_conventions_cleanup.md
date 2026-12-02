# PLAN — conventions cleanup: only rules, fewer tokens, less ceremony

> Status: **IMPLEMENTED, 2026-12-02.** P1–P9 merged (#199–#207), P10 promoted twice (`a7a08b5`, `198fc67`) and
> bumped in all ten consumers with automatic Dependabot pin updates installed; deviations and follow-ups at the end.

## 1. Goal

Owner, 2026-12-01: the rules are cluttered; code must be written much faster and with better quality.

| Load (measured on `cd19c17`) | Today | Target |
|---|---:|---:|
| Session start (`node settings/hooks/load-instructions.mjs`, success output) | 25.6 KB | ≤ 9 KB |
| Mandatory reads in this repo (README + module_rules + architecture) | 83.7 KB | ≤ 6 KB |
| `implement` / `test`, no file | 322.7 / 315.3 KB | ≤ 75 / 65 KB (coai v20 bodies kept, Q1-C) |
| `plan` / `pr` / `policy` | 164.9 / 189.8 / 287.0 KB | ≤ 70 / 55 / 100 KB |
| All rule files | 406 KB, 42 rules | ≤ 160 KB (≤ 120 KB once coai drops v20, Q1) |

Session analysis 2026-11-01..12-01 (45 main sessions, 1 775 subagent transcripts): code edits 2.5 % of tool time,
rule/plan/gate ceremony 10.5 % (17.4 % in gated sessions); `rules.mjs` ran 2 212 times, 1 919 of them in subagents;
the guard refused 327 launches; 703 `review_code` rounds (23 h waiting), one session 49 plan + 100 code rounds;
50 MB of plan-file reads; 398 Edit-before-Read refusals. Owner words: "не хочу овер дохуя бюрократии, но и
контроль тоже нужно сохранить" (11-04), "логику гейтов … нужно упростить" (11-22).

## 2. Invariants

1. `npm test`, `npm run check`, CI `tools · selftest` green after every PR.
2. Resolver contract unchanged: ENTRY steps (including "Include `gpu` before GPU work"), `check|explain|read`,
   frontmatter schema, 32 KiB per read, always-core ≤ 16 KiB, the 22 one-read promises of `selection-matrix.mjs`.
3. coai reads `common/coai-*.md` at its pin (`prepare-gate.mjs`: frontmatter, `<!-- coai-X vN -->`, exact heading;
   `snippetVersion.test.ts` hashes and wording; `src_mcp/tests/StageRulesTests.cs:130` pins the mounted tier at
   65 336 bytes). coai's candidate checks (prepare:gate, extension tests, `StageRulesTests`) are green BEFORE promotion; its bump
   PR (gitlink + test updates together) merges AFTER promotion, on full CI (P10).
4. Consumers' C# leftovers guard reads `## Tokens` from `common/test-leftovers-detail.md`, else
   `common/test-leftovers.md` (`LeftoversGuardTokens.cs` in mcp, creds, benchmark, coai); Node reads it at
   `tools/leftovers-check.mjs:638`. These two file names and the table stay.
5. The private sibling extracts `<!-- core:begin/end -->` spans from the test-leftovers files: the spans and file
   paths stay; their content may shrink (F26 stays the owner's parked item).
6. Guard: fails open, never allows or rewrites, its table equals the rule's table.
7. No requirement is lost silently: every removed requirement is in the PR body as *dropped (owner, § 9)* or *moved
   to `<file>`*. History is not a requirement.
8. `release` moves only via `promote-release`, and only after the owner says go.

## 3. Decisions (owner, 2026-12-01)

D1 rules hold rules: no dates of events, incidents, "measured …", migration notes; the why is ≤ 1 sentence.
D2 ⌈1.5·N⌉ scouts stays. D3 scouts = built-in `Explore` + `model: "sonnet"`; read-only judges = built-in `Plan` +
`model: "opus"`; coders = `general-purpose` + `sonnet`. Explore/Plan start without CLAUDE.md/AGENTS.md
(code.claude.com/docs/en/sub-agents); their default model depends on the parent and provider, so the model is always named.
D4 coai text = only what coai ships (form: Q1). D5 the 2026-10-31 "no trimming of rule text" no longer applies to rules.

## 4. Change map — one PR each, every cut lands with the test change that lets it pass

**P1 subagents (points 6, 7).** `common/subagent-models.md` → ≤ 2.5 KB: the D3 table, ⌈1.5·N⌉ with a written focus
each, coder brief (files, change, scenarios, commands, "Read before Edit; re-Read after another writer"), judge
for review/design/verify, Fable rows per Q2, model named on every launch, effort `high`. Selected for plan,
implement, test, audit, policy: its own expected task set in `tools/rules.test.mjs:200-240` (the 14-task constant
stays for plan-change-control until P5). While the body freeze lives (until P9), every PR runs
`node tools/rule-bodies.mjs --update <each edited id>`.
`settings/hooks/subagent-model.mjs`: new `ROLE_DIGEST`/`TEACH_TEXT`; `DENY_TEXT` names the fix per type; logic
unchanged; `GUARD_VERSION` 4; `RELEASED_GUARD` in `settings/hooks/lib/user-guard-install.mjs`; literals in
`tools/subagent-model-hook.test.mjs:418-429`, `tools/ensure-user-guard.test.mjs:412-414`,
`tools/install-user-hook.test.mjs`; `tools/lib/role-table.mjs`, `rule-roles.mjs`, `rule-smoke.mjs:286-300`,
`tools/fixtures/behaviour/*.json`, `tools/smoke-rules.test.mjs`; `.claude/hooks/` copy.
New test: one `$HOME` shared by a v4 and a v3 project (`ensure-user-guard.mjs:80-88`): v4 stays installed, a v3
project launch with a named alias is still allowed.

**P2 coai (point 5).** Q1-C: the six bodies stay byte-equal to v20. Their frontmatter narrows (coai strips it, so the
body hash holds): review-gate + caller → plan, implement, pr; document-gate → docs, plan; feature-gate → release;
consultant → implement, test; question-consultant → plan. The P9 history test skips `common/coai-*.md`. Text outside the six files goes (`pull-requests.md` keeps one line,
`plan-change-control.md`, `automated-checks.md:48`, `subagent-models.md`, `rule-ownership.md` examples). Cadence:
plan stage once per plan, code stage once per PR.

**P3 always-core and repo docs (point 1).** `coding-style` 2.9→1.3 KB, `security` 8.6→1.6, `task-lifecycle`
9.2→2.5, `knowledge-base` 3.6→1.0; new `common/one-road-in.md` 1.5 KB (security 33-85 + reuse-first 54-102 +
"a delegated control is a request until observed"; tasks implement, audit). `.agents/PROJECT.md` requires only
`research/architecture.md`; `README.md` ≤ 4 KB; tools table → `research/module_tools.md`; history parts of
`research/module_rules.md` deleted. Test: hook success output ≤ 9 KB.

**P4 workflow, part 1.** Merge `automated-checks` + task-lifecycle §2 into `pull-requests.md` (4 KB); cut
`git-workflow.md` to 4.5 KB (shared-tree rituals → 4 lines); `development-workflow.md` steps → 1.2 KB; new
`common/release-deploy.md` 6 KB (release part of development-workflow + `post-deploy-checks` + tag push);
`rule-ownership.md` 3 KB with D1 replacing "Evidence keeps its story" (lines 33-57, 132-133, 150) and the caveat
section from knowledge-base. Delete `automated-checks.md`, `post-deploy-checks.md`; in the same PR retire the
live-id assertion of `tools/rules.test.mjs:146` (provenance checks 147-149 stay), and retire `tools/moved-blocks.mjs`,
`research/moved-blocks.json` and `tools/moved-blocks.test.mjs` (P7 and P8 cut 22 of its 25 pinned blocks).

**P5 workflow, part 2 — change control (Q3).** If dropped: delete `plan-change-control.md`,
`tools/lib/plan-ledger.mjs`, `tools/plan-ledger.test.mjs`, `tools/plan-change-rule.test.mjs`, the ledger part of
`tools/plan-lifecycle.mjs`; keep `STOP_PHRASE` for `isFullyDone` (`plan-lifecycle.mjs:146`) as a local constant.
`planning-docs.md` → 5 KB with change control in two sentences (each change after approval is one line in the
plan's `## Changes` list, so a later session can count it; at the second line, stop and re-review the whole plan), plan document ≤ 45 KB (change 2), status ≤ 2 lines, index row ≤ 1 line.

**P6 test-leftovers.** `common/test-leftovers.md` → 2.5 KB author rules (spans kept, no `depends`);
`common/test-leftovers-detail.md` → ≤ 18 KB spec, `## Tokens` kept, path-selected (owned/leftovers/sweep/janitor,
`raw-temp-baseline.json`, fixtures, compose, workflows, `common/test-leftovers*.md`) with path_tasks implement,
test, audit, release, policy, **pr**; `-baseline.md` and `-exemptions.md` stay as files (their line-8 spans,
invariant 5), ≤ 2 KB each, same path selection; janitor rule → 1.5 KB, contract → `tools/janitor.sh --help`.
Tests: drop the "nothing lost" fixture and size caps of `tools/test-leftovers-rule.test.mjs`; keep 73-92 with
`--file common/test-leftovers-detail.md` on both reads and the fixture grown past 32 768 bytes; keep the selection
cases (update expected ids).

Every PR that changes a selector adds one representative scope per newly path-selected rule to
`tools/selection-matrix.mjs` (`selection-matrix.test.mjs:87-91` needs each rule in some scope) and a `GATES` record
(`selection-matrix.mjs:78`: reason, one positive and two negative cases) per newly `path_tasks`-gated rule, and
updates `tools/rules.test.mjs` (~503, "no path_tasks gate") once; the 22 promises stay.

**P7 testing, http, reliability, measurement.** `testing.md` → 11 KB (+ generated-code-tests; .NET runner block →
`csharp/dotnet-build.md`; runner/shim → path-selected `common/test-runner-bounds.md` 2 KB); `scenario-tests` 3 KB;
`measurement` 2 KB (benchmark + `**/RESULTS_*.md`); `reliability` 7 KB (.NET specifics → `csharp/doctrine.md`);
`http-contracts` 4 KB, path-selected, keeps `depends: common.testing` (`tools/rules.test.mjs:265`). Tests:
`testing-rule.test.mjs` keeps the structural checks, drops the phrase list; `audit-ledger.test.mjs` keeps
integrity (53-76), drops exact sentences; `parity-matrix.test.mjs:279` reads headings from the live catalog.

**P8 core and language rules.** `logging-serilog` 3.5 KB (paths + task logging; fix the theme contradiction and the
`AddDewFlowLogging` DoD), `utc-timestamps` 1.3 KB (storage + DB paths), `platform-limits` 1.8 KB (release part →
`release-deploy.md`), `local-cpu-budget` 3 KB (+ 3 GPU lines: one job at a time, card idle, never held across a wait
for a person; task gpu added), `durable-status` 1.5 KB (ui + UI paths), `reuse-first` 1.2 KB, `csharp/*` 5.3 KB,
`rust/doctrine` 2 KB, `typescript/doctrine` 1.9 KB, new `common/dependencies.md` 1.5 KB. Delete `gpu-lease.md`.

**P9 locks retired last.** `tools/rule-bodies.mjs` + `research/rule-bodies.json` (after P7 moved its readers),
the live-id assertion of the migration map (hashes kept). Add the
guards that replace them: a per-task byte budget test (§ 1 targets, `plan` included) and a "no event history" test
(dates outside backticks, "Measured"/"incident" lines) in `tools/rules.test.mjs`.

**P10 release.** Owner's go → in a coai branch at the candidate sha: `prepare:gate`, extension `npm test`,
`StageRulesTests` re-measured, all green (its `pin-check` is red until promotion — expected) → `promote-release` →
coai's full CI re-run against `release`, then merge (if it fails: revert on `main` and promote the revert — the
forward rollback of README § editing discipline — before any other bump) → bump PRs in 10 consumers (rag_qln, mcp,
sidecar_rust, benchmark, creds, coai, wsl_care, vscode_kit, r9700, mods; pinned-by repos last), each: `rules check`,
`adapter-check` (hook v4; the marketplace-step delta of `ROLLOUT.md:143-149` for old pins), `pin-check`, the C#
leftovers guard.

Point 8 items live in the PR that owns their sentence: scouts and judges are `Explore`/`Plan`, which load no
AGENTS.md and so run no entry procedure; their brief names the rule files to read → P1. A `general-purpose` coder
keeps the normal entry procedure (invariant 2). Cadence → P2; plan size → P5; Read-before-Edit → P1.

## Changes

- 2026-12-01 (1): `moved-blocks` retires in P4, not P9 — P7/P8 cut the blocks it pins byte for byte (found by the P8 drafting judge).
- 2026-12-01 (2): a plan document may hold 45 KB, not 15 KB — 744 existing plans measured (median 17 KB; stories documents median 70 KB); plans hold no history either (owner).
- re-reviewed 2026-12-01
- 2026-12-01 (1 after the re-review): P10 is the last bump by hand — it also installs automatic pin updates in each consumer: Dependabot `gitsubmodule` for the conventions mount, auto-merge only for a PR whose whole diff is that gitlink, opened by Dependabot itself, and moves the pin forward to the current `release` tip, with green CI; `pin-check` reports on ordinary PRs and fails only on a schedule (owner: no manual bumps; consultant agreed; a floating unpinned mount was ruled out). Tests: a pin-only bot PR merges; a mixed diff, a non-bot author, a backward pin and red CI do not; a stale pin fails only the scheduled run.

The owner re-reviewed the delivered P1–P9 on 2026-12-01 and accepted them; that is the re-review above.

## 5. Order

P1 → P2 → P3 → P4 → P5 → P6 → P7 → P8 → P9 → P10. Each PR: `node tools/selection-matrix.mjs --write`, the `--bytes`
table and the `plan` bytes before/after in its body, the dropped/moved list (invariant 7). ≤ 3 open PRs.

## 6. Edge cases

- Old-pin consumers keep old text; CI shows "stale" once `release` moves — expected, cleared by the bump.
- User guard: v4 installed by one consumer, a v3 consumer still wires its v3 project hook; same logic, different
  teach line until its bump (P1 test).
- coai at an old pin builds as today; at the new pin its versions and tier size change in the same PR.
- No consumer `.agents/rules` `depends` on a shared id (checked 2026-12-01).
- `selection-matrix --write` is deterministic; a re-run gives the same file.

## 7. Verification

```bash
npm ci --ignore-scripts && npm test && npm run check
node tools/selection-matrix.mjs --bytes; node tools/plan-lifecycle.mjs; node tools/ownership-check.mjs
node settings/hooks/load-instructions.mjs < /dev/null | tee /tmp/h | wc -c; grep -c INCOMPLETE /tmp/h   # ≤ 9 KB, 0
echo '{"tool_name":"Agent","tool_input":{"subagent_type":"Explore","prompt":"x"}}' | node settings/hooks/subagent-model.mjs
```

P10 smoke run (PROJECT.md: behaviour is validated in a bounded smoke run, not by loader output):
`tools/smoke-rules.mjs` with one Explore scout, one Plan judge and one coder on a fixture task — each reads the
rules its brief or entry names and applies one named behaviour (scout: ⌈1.5·N⌉; judge: reads the listed rule;
coder: RED test first). P10 per consumer: `rules check`, `adapter-check.mjs`, `pin-check.mjs`, its CI; coai: `npm run prepare:gate`,
`npm test` in `src_vs_code`, `dotnet test`-free MTP run of `StageRulesTests`.

## 8. Definition of Done

- [ ] § 1 targets met; the new budget and history tests are green.
- [ ] Explore/sonnet scouts ⌈1.5·N⌉, Plan/opus judges; guard v4 released.
- [ ] coai text per Q1; coai candidate checks green before promotion, its bump PR merged on full CI after it.
- [ ] Every PR lists dropped (owner) / moved requirements.
- [ ] Promotion and ten bumps done after the owner's go.

## 9. Owner questions

Decided 2026-12-01 in the session (owner: "continue autonomously"; consultants first): Q1 C — the stale v1 tool
names are a coai follow-up (A or B when coai drops `prepare-gate`); Q2 keep Fable for plan → epics and security
judgement, drop the cornerstone quota and its ledger; Q3 one sentence ("at the second change after approval, stop
and re-review the whole plan"), ledger and checker go; Q4 "one file, small change; in doubt, delegate". Q5 open:
the release waits for the owner.

The options as asked:

- Q1 coai form — A six files on the v2 protocol (~8 KB) / B one 1.5 KB "when to call" rule kept at
  `common/coai-review-gate.md` (for `gate-snippet-check.mjs`), server instructions say how; coai must drop
  `prepare-gate` before its next bump / C six files byte-equal to v20 (47.8 KB), selection narrowed: the § 1 targets
  are the C targets, and the history test skips `common/coai-*.md`.
- Q2 Fable rows and the cornerstone quota ledger — keep / drop.
- Q3 plan change control (ledger + checker, 13 KB in 14 tasks) — drop to one sentence / keep.
- Q4 the 50-line small-edit bound — "one file, small" / keep exact.
- Q5 the release (P10) — go now / after review.

## Deviations

- P10 became P10a (pin-bump guard, `pin-check --warn`, templates; #209), P10c (the autobump decision as a reusable
  workflow called `@release`, consumers keep a stub; #210) and P10b (the bumps). The first template judged every
  Dependabot PR as a conventions bump — found in the first consumer bump (mcp), fixed before any repo required it.
- Budgets are KiB, as the session-start hook test already read "KB"; `implement` is 75,966 B against 76,800 B.
- The bounded smoke run of § 7 (`tools/smoke-rules.mjs` with one Explore scout, one Plan judge, one coder) was NOT run:
  it is a paid run and is left for the owner (follow-ups). Evidence in its place: the session that did this work launched
  Explore scouts on Sonnet, Plan judges on Opus and general-purpose coders on Sonnet per the new table, and the judges
  read the rule files their briefs named.
- The automation was checked live: a non-conventions Dependabot PR passed `autobump / decide` with "not a conventions
  bump" (mcp #90). The first real conventions bump PR is the end-to-end check of auto-merge (token rights on a Dependabot
  `pull_request` run are documented, not yet observed).
- Measured result: `implement` 322.7 → 76.0 KB, `test` 315.3 → 57.4 KB, `plan` 164.9 → 49.3 KB, `pr` 189.8 → 40.9 KB,
  `policy` 287.0 → 36.7 KB, session start 25.6 → 8.7 KB; coai's reviewer rule tier 65,336 → 24,486 characters.

## Follow-ups for the owner

| Item | Where | What is needed |
|---|---|---|
| Required `autobump / decide` and "Allow auto-merge" | mods, wsl_care (rulesets) | a ruleset edit — owner's go (rulesets need it) |
| No branch protection, so no auto-merge | vscode_kit, r9700, rag_qln (private, free plan) | protection (rag_qln needs Pro or public) or keep merging Dependabot's conventions PRs by hand |
| A release that changes a hook | every consumer | Dependabot moves only the pin; `adapter-check` goes red until someone copies `settings/hooks/` — a hook-sync design (e.g. settings pointing at the mount) is open |
| Stale code pins | rag_qln (`external/dew_flow_mcp`, `external/dew_flow_benchmark`) | a code-pin bump with its build; the weekly strict pin-check fails until then |
| coai v1 tool names in the six coai rule bodies | coai repo (Q1-C) | coai updates its snippet text |
| Old open Dependabot PRs in the protected repos | mcp, sidecar, benchmark, creds, coai | they get the new required check on their next rebase |
| `RuleFiles.DefaultBudgetBytes` = 93,301 | coai | may be lowered now that the tier is 24,486 characters |
| The bounded behaviour smoke run of § 7 | this repo | `node tools/smoke-rules.mjs` with an Explore scout, a Plan judge and a coder — a paid run, owner's go |
| Timing tests 22b/22c of `raw-temp-baseline.test.mjs` | this repo | fail under heavy machine load; pass alone |
