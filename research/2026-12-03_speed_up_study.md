# Speeding up work under the conventions without losing quality — study 2026-12-03

The owner asked: what can make development under these conventions faster (change, drop or add steps) while
quality stays where it is. This record holds the measurements, the step map, the friction found in past work,
the consultants' advice, and a ranked set of proposals. **Nothing here is decided.** Each proposal names what it
changes, why quality holds, and what to measure. The owner picks what to start.

## 1. Sources

- **PR and CI numbers:** `gh` read calls over the 11 repositories that follow the conventions, PRs merged
  2026-11-02 .. 2026-12-02. PR time is merge minus creation. CI wall time is run update minus creation (it
  includes queueing). Commits, threads and CodeRabbit counts are a sample of 15 PRs per repository.
- **Step map:** this repository's `ENTRY.md`, `common/*.md`, `tools/`, `settings/`, and the research plans.
- **Friction:** the operator's agent work notes (about 45 notes on PRs, CI, reviews, plans, releases and
  hooks), plus the measured figures in [PLAN_conventions_cleanup.md](PLAN_conventions_cleanup.md).
- **Consultants:** one `consask` question (the ranking; one model answered, the second was out of quota, the
  third is switched off) and one `cons` consultation (which mistakes a hook or helper can block). Two of the
  `cons` claims were checked here (§ 5).

## 2. Where the time goes

### 2.1 CI and merge, human and agent PRs

| Repository | PRs | Merge time median / p90 | CI wall median / p90 | PRs with a failed run | Commits per PR, median |
|---|---|---|---|---|---|
| conventions | 106 | 18 m / 5.7 h | 73 s / 182 s | 2 | 2 |
| connect_other_ais | 100 | 2.1 h / 5.5 d | 32 m / 52 m | 31 | 6 |
| creds_for_devs | 86 | 57 m / 18 h | 6.1 m / 19 m (extension job 15 m / 23 m) | 30 | 9 |
| amd_r9700_tuning_ai | 44 | 45 m / 150 m | 32 m / 55 m | 5 | 3 |
| benchmark | 104 | 17 m / 69 m | 10 m / 15 m | 11 | 3 |
| mcp | 21 | 18 m / 67 m | 8.9 m / 17 m | 2 | 1 |
| sidecar_rust | 20 | 31 m / 55 m | 10 m / 17 m | 1 | 1 |
| mods | 34 | 10 m / 39 m | 60 s / 139 s | 7 | 5 |
| wsl_care | 19 | 31 m / 54 m | 6 m / 15 m | 0 | 1 |
| vscode_kit | 19 | 30 m / 40 m | 6.7 m / 13.6 m | 0 | 1 |
| rag_qln | 44 | 9 m / 57 m | 3.4 m / 6.8 m | 9 | 2 |

"PRs with a failed run" is an upper bound: any failed run of the main workflow on the PR.

- In the slow repositories, CI is the main phase: the merge follows the last CI run within 0–2 minutes (median).
- The slow jobs are single serial jobs: connect_other_ais "Windows · mcp" (about 39–43 m) and "macOS · mcp ·
  server · bench" (about 33–40 m); amd_r9700 "tests · static · leftovers · plans" (about 31–34 m); creds
  "extension · typecheck · test · package" (about 22–24 m).
- With a 30-minute run, every extra push costs about 30 minutes. In connect_other_ais and creds, up to 31 % and up
  to 35 % of PRs had a failed run (31 of 100, 30 of 86; upper bounds, as above), and the median PR has 6–9
  commits.
- Review rework is heavy only where CodeRabbit comments (conventions, connect_other_ais, creds).
- The long p90 tails (5.5 days, 18 hours) are not explained by the wait after CI: the idle time after the last CI
  run has a p90 of only 19–38 minutes. So the days went before or between CI runs (open work, many pushes, or a
  PR left open). This study did not measure which.

### 2.2 Agent time inside a task

From [PLAN_conventions_cleanup.md](PLAN_conventions_cleanup.md) § Evidence (45 sessions):

- Code edits are 2.5 % of tool time. Rule, plan and gate ceremony is 10.5 % (17.4 % in gated sessions).
- 703 external `review_code` rounds took 23 hours of waiting. One session had 49 plan rounds and 100 code rounds.
- The cleanup cut the implement rule load from 323 KB to 76 KB. A plan + implement + pr + release scope still
  loads about 120 KB. 47 KB of that is six files about the external review gate, which the cleanup kept
  byte-equal on purpose.

### 2.3 Rollout of a convention change

Manual promotion came 2 m to 1 h 46 m after the merge. The consumer bump PRs then came with the daily Dependabot
run, and each merged 3 m to 1 h after it opened. Full interval from the merge on main to a merged consumer pin,
for the consumers measured: 198fc67 — 3 h 57 m (mods) and about 5 h 45 m (wsl_care, vscode_kit, amd_r9700);
40fe0c8 — 2 h 05 m (benchmark), 5 h 08 m (mods), 7 h 08 m (amd_r9700). The other seven consumers had no merged
40fe0c8 pin about 17 hours after the merge (their daily runs had not come yet, and the GitHub Actions outage of
2026-12-02 fell in that time). The 3-day Dependabot cooldown is already fixed (#212).

## 3. The mandatory steps that cost the most

| Step | Kind today | Cost | What makes it heavy |
|---|---|---|---|
| External plan review + code review, every finding resolved, repeat until the verdict advances | hard (server) | minutes per round, hours in total | no round bound in the rule; 47 KB of rule text; part of it is history (a "round ten" story, notes about a body check that the cleanup retired) |
| Code review in 5 layers: own reviewer subagents, external gate, re-read the diff, CodeRabbit threads, SonarCloud + CodeQL | mixed | minutes to hours | the same ceremony for a one-line docs fix and for a security change |
| Plan for "non-trivial" work; after approval the second accepted change stops all work (whole re-review + owner) | discipline only | hours plus an owner wait | "non-trivial" is not defined; the counter tool was retired; one plan stopped 11 times; a missed count was found a day later 4 times |
| Max 3 open PRs | discipline only | owner wait | about 80 dated owner exceptions in 5 weeks, many for bot or pin-bump PRs |
| Worktree for every change, cleanup after merge | discipline only | seconds to minutes | no hook; a mistake (edit in the main checkout) costs much more than the step |
| Knowledge-base update and plan completion check "after every change" | discipline (CI also checks the plan state) | minutes | the plan check runs from three triggers; CI alone covers it |
| Test evidence written 4 times: commit body, PR text, summary, DoD ticks | discipline | minutes | duplicate text |

## 4. Recurring friction in past work

1. **Owner waits that a standing rule could remove:** PR-cap exceptions, approvals to resolve the agent's own PR
   threads or delete its own branches, release-environment clicks.
2. **Plan-change control done late or done heavily:** missed counts, then whole-plan stops and re-reviews.
3. **Fragile CI and tools:** flaky Windows sweeps and leftovers-guard tests (root cause not investigated); macOS
   jobs cancelled with zero steps (no runner); line-keyed exemption lists; GitHub outages; a review server that
   needs a manual reconnect after a drive comes back.
4. **Agent mistakes that only a note prevents:** a merge with no checks reported, a push after a failed check
   piped into `tail`, a commit during a half-done merge, wait loops with no deadline (a conflicting PR gets no
   CI), `pgrep -f` waiters that match their own shell, edits in the main checkout.
5. **Release order:** a merge on main while a promotion waited (a tag was lost); a promotion while a consumer
   release was running (red pins).

## 5. What the consultants said, and what was checked

**`consask` (one model answered):** first shorten CI in the two slow repositories, then bound the external
review, then pilot a narrow low-risk tier, then count material plan changes with a tool, then exempt verified bot
PRs from the PR cap. It rejected three ideas as stated: moving slow OS jobs to main or to a label (loses
platform coverage before merge), treating round three as approval (can pass a known blocker), and promoting every
green commit (removes the release boundary that protects consumers). Its measure for any pilot: compare matched
PRs within one repository and risk tier on time to merge, owner-blocked hours, and escaped defects by severity.

**`cons` (reads this repository):** ranked by hours saved per line of code: (b) `set -o pipefail` in the shared
check-and-push command; (a) a merge helper that compares the expected check names for the base branch with
`statusCheckRollup` and merges with `--match-head-commit`, failing closed; (d) one deadline for every PR wait,
with an immediate stop on `CONFLICTING`; (f) a `PreToolUse` guard for `Edit`/`Write`/`NotebookEdit` that refuses a
target inside the primary checkout; (c) a conflict check at the real commit boundary (`git ls-files -u`, marker
lines in the staged diff), because a check before `git add -A && git commit` sees the old index; (e) wait on the
child's pid, keep `pgrep` as advice; (g) keep the plan-change count as advice, because a tool cannot count a
change that nobody recorded.

**Checked here:**
- `false | tail && echo WOULD_PUSH` prints the marker. Under `bash -o pipefail` it does not print it and exits 1.
- `node .github/scripts/branch-protection.mjs` (no `--apply`): `main` and `release` match
  `.github/branch-protection.json`.

## 6. Proposals, ranked

Each proposal keeps every check that finds real defects. It removes waiting, duplication or a manual step.

| # | Proposal | Why quality holds | Measure (baseline in § 2) |
|---|---|---|---|
| P1 | **Shorten the CI critical path** in connect_other_ais, amd_r9700 and the creds extension: split the serial job into parallel jobs, cache by lockfile and OS, cancel superseded runs on the same PR | every check still runs before merge, on every OS | push-to-all-green p50/p90; runner minutes per merged PR; failures after merge per platform |
| P2 | **Helpers for the note-only mistakes**, in the order of § 5 (pipefail, merge helper, PR waiter with deadline, main-checkout edit guard, commit-boundary conflict check). The waiter also re-runs a job cancelled with zero steps, at most once | adds checks, removes none | count of these incidents per month (baseline: the notes in § 4) |
| P3 | **Bound the external review:** round three is a decision point, enforced in the server, never an automatic pass. The implementing agent may still fix a finding, but it may not dismiss its own open MATERIAL finding: that goes to an independent decider (the owner, or a judge that did not write the change). A material finding that is neither fixed nor accepted by that decider blocks the merge, and every rejected material finding is listed in the PR text. Shorten the six gate rule files to the actions a caller takes; move the history to `research/` | every material finding still gets a decision, by someone other than its author; the decision moves earlier | p95 rounds per stage; blocked minutes; material defects first found after round three (needs the baseline from past rounds first) |
| P4 | **A narrow low-risk tier, as a pilot:** docs corrections, verified conventions-pin bumps and lockfile-only dependency bumps skip the plan and get ONE independent review. Agent instructions, security, release logic and public contracts stay on the full path even for one line | the tier is defined by checkable facts (author, changed paths), like `pin-bump-guard`; required CI still runs; a sample also gets the skipped reviews in shadow | eligible PRs' time to merge and agent minutes; defects only the shadow reviews found, per 100 PRs |
| P5 | **Plan changes: classify, then count.** Wording fixes and fixes that bring the code back to the approved behaviour do not count. A changed acceptance criterion, public contract, security assumption or owner scope is shown to the approver at once. A tool diffs the plan against its approved revision and lists edits that have no ledger line | an unrecorded change becomes visible (the case a ledger counter misses); material changes still reach the approver | owner-blocked hours; whole-plan reviews per plan; unrecorded material changes in sampled diffs |
| P6 | **Standing owner rules for mechanical items:** verified bot pin-bump and lockfile PRs are outside the 3-PR cap (at most one per consumer); the agent may resolve threads on its own PR after it answered them, and delete its own merged branches | branch protection and required CI still decide the merge; the cap still limits human work in flight | owner exceptions per week; pin lag; merge time of human PRs |
| P7 | **Flaky jobs get an owner and a deadline:** the job stays required while its root cause is fixed. Until then one re-run per PR is allowed and logged (job, PR, date); a second red blocks the merge. A job leaves the required set only when another required check covers the same behaviour, and the owner agrees — never a silent re-run | no defect-finding job stops gating without a replacement | flaky re-runs per week; time from first flake to root-cause fix |
| P8 | **Fewer duplicate steps:** the plan-state check only in CI (drop the other two triggers); test evidence written once in the PR text, with the summary linking to it | the same check and the same evidence remain | ceremony share of tool time (baseline 10.5 % / 17.4 %) |
| P9 | **Batched promotion** with one representative consumer check before the promotion, instead of promoting every green commit | keeps the release boundary. The representative check is an early warning only; every consumer is still protected by its own required CI on its bump PR, which must be green before that consumer takes the pin, so an incompatibility unique to another consumer stops at that consumer | merge-to-consumer-pin time (baseline in § 2.3: 2–7 h for the consumers measured, more than 17 h for the rest); consumer bump PRs that go red after a promotion |

**Not proposed, because they lower quality:** slow OS jobs only on main or only on a label; an automatic pass at
round three; promotion of every green commit; dropping the own-reviewer layer for every change.

**Not measured:** how many of the 80 PR-cap exceptions were bot PRs; how many material defects the external gate
found after round three; how much CI time the strict "up to date" branch rule adds through re-runs.

## 7. Suggested order

1. P2 and P6: small, no quality trade-off, removes owner waits and the costliest mistakes.
2. P1 in connect_other_ais first (largest CI share), then amd_r9700, then creds.
3. P3 and P8: rule text and server work; needs the past-round baseline for P3.
4. P4 and P5 as pilots with the shadow sample; widen only on the measured result.
5. P7 and P9 as they come up.
