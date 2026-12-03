# PLAN — one shared helper waits for a pull request and merges it only when it is safe

> Status: **IMPLEMENTED, 2026-12-03.** Merged in #217 (`3845eeb`); changes 1–4 with two whole-plan re-reviews; deviations at the end. Scope: `tools/pr-gate.mjs` and its tests, two rule
> lines in `common/pull-requests.md`, one in `common/git-workflow.md`, `research/module_tools.md`. Proposals P2 (part)
> and P6 (part) of [the speed-up study](2026-12-03_speed_up_study.md), accepted by the owner 2026-12-03.

## Goal

Agents lose hours to the same PR mistakes, each prevented today only by a note
([study § 4](2026-12-03_speed_up_study.md)):

- **(a) merge with checks absent:** a script saw "no checks reported" and merged an untested PR.
- **(d) waits with no deadline:** a PR with a merge conflict gets no `pull_request` run, and the waiter hung all night.
- **zero-step cancels:** a job that never got a runner is cancelled with zero steps and needs one manual re-run.
- **(b) masked failure:** `check | tail && git push` pushed after a failed check (no `pipefail`).
- **owner waits:** the 3-open-PR cap (`common/pull-requests.md:29`) needed about 80 one-off exceptions in 5 weeks, many
  for bot PRs.

Done means: one helper that every repository runs from its mount does (a), (d) and the zero-step re-run the same safe
way; the rule says to use it; the masked-failure line is in the git rule; verified bot PRs do not count toward the cap.

## Design

`node .agents/conventions/tools/pr-gate.mjs <wait|merge> --repo <owner/name> --pr <n> [--deadline-min 45]
[--expect "<check>,<check>"] [--method squash|rebase]`

1. **Expected checks.** The union of: the base branch's classic protection contexts
   (`repos/{r}/branches/{base}/protection/required_status_checks`), its ruleset contexts
   (`repos/{r}/rules/branches/{base}`, type `required_status_checks`), and `--expect`. Only a 404 "Branch not protected"
   or "Required status checks not enabled" (a protected branch with no required checks) and a 403 whose message is
   GitHub's plan text ("Upgrade to GitHub Pro or make this repository public…", on either read) mean "none there"; any other failed read (another 403, a 5xx, a timeout) is a refusal, so a token that cannot read
   the protection never hides a required check. The union is read again on EVERY pass (a check made required during
   the wait counts before the merge); the rulesets are read page by page (at most 10 pages, else a refusal); a failed
   read on the first pass refuses, a later one counts as a failed poll read. If the union is EMPTY, the helper refuses (on a later pass: a failed poll read) and names `--expect` (fail
   closed: a repository with no protection must say what it expects). Every `gh` call carries `-R <r>` or the full
   `repos/<r>/…` path, never the current directory's repository.
2. **One loop, one deadline.** A monotonic deadline (default 45 min, max 360). Each `gh` call goes through
   `tools/lib/proc.mjs` `run()` with a 60 s ceiling (and never longer than the time left); the sleep (20 s) is cut to the
   time left. Each pass reads `gh pr view --json state,mergeable,headRefOid,statusCheckRollup`, the workflow runs of the
   head (`repos/{r}/actions/runs?head_sha=<full sha>`: a run that ended `startup_failure` has zero jobs and so no check in
   the rollup; only the LATEST run per `workflow_id` and event counts, by `run_number` and then `run_attempt`, so a
   failure that a later run of the same workflow replaced does not block) and, in `merge` mode once the checks are
   ready, ALL review threads (GraphQL `reviewThreads`, 100 per page, every page). A failed read in a poll is counted;
   three in a row end the run (exit 8).
3. **Decision per pass** (a pure function `decide(snapshot, expected, state)`, unit-tested):
   - PR not OPEN → exit 2 (`closed` / `merged`).
   - `mergeable == CONFLICTING` → exit 3 at once (no CI will come).
   - a check with conclusion `failure`, `timed_out`, `action_required` or one the helper does not know → exit 5, names
     it.
   - a workflow run of the head that ended `startup_failure` (it has no check): on any event but `pull_request_target`
     it is a broken workflow → exit 5 at once. On `pull_request_target` (blocked by GitHub in public repositories since
     2026-12-02: a workflow left on it, or main's old copy on the PR that moves it, fails at startup on every PR) it is
     named as not counted while every expected check is present; with one missing it waits while a head run is unfinished
     or a check pending, and is red after two passes in a row with neither.
   - a check `cancelled`: its `detailsUrl` names `/actions/runs/<run>/job/<job>`; the helper reads that one job
     (`repos/{r}/actions/jobs/<job>`), each job once, at most 4 reads at a time. Zero steps and no `runner_name` → re-run that run's failed jobs once
     (`gh run rerun <run> --failed -R <r>`); the same job name cancelled again in that run → exit 5. A cancel WITH steps,
     a URL that does not name a run and a job, or a job that cannot be read → exit 5 (never a silent re-run).
   - an expected check absent, or any check pending → keep waiting.
   - all checks present and pass/skipped/neutral, no expected one missing → ready.
   - the head SHA changed since the last pass → forget the re-run memory for the old head and evaluate again.
4. **wait** and **merge** print a first line (mode, PR, deadline) before any read, then one line per change of state and exits 0 when ready. **merge** additionally refuses an unresolved
   review thread (exit 6) and runs `gh pr merge <n> --<method> --match-head-commit <the head it judged>`; GitHub refusing
   (head moved, rule) → exit 7 with GitHub's text. It never passes `--admin` and never auto-merge.
5. **Deadline** → exit 4, with the last snapshot (missing and pending checks named).
6. Final line on stdout is JSON: `{verdict, exit, head, missing, pending, red, notCounted, reruns}`.

Exit codes 0 ready/merged · 2 not open · 3 conflict · 4 deadline · 5 red · 6 open thread · 7 merge refused · 8 bad
input or failed read.

## Rule lines

- `common/pull-requests.md` item 6: add "Wait for and merge a pull request with
  `node .agents/conventions/tools/pr-gate.mjs` (merge only through it, or check the same things by hand)".
- `common/pull-requests.md:29` item 8: "Dependabot pull requests and conventions pin bumps that pass `autobump / decide`
  do not count toward the three."
- `common/git-workflow.md` § Claims about state: "A command that pipes a check into another program and then acts on
  the result (`check | tail && git push`) starts with `set -o pipefail` in the same shell call."

## Test plan

`tools/pr-gate.test.mjs`, the `gh` runner injected (no network), real `decide`:

1. One unrelated green check, the expected CI absent → waits, deadline → exit 4 naming the missing check (the cons case).
2. `CONFLICTING` → exit 3 on the first pass, no wait.
3. Permanently empty rollup with expected checks → exit 4, never 0.
4. A `gh` call that hangs → killed at its ceiling, counted as a failed read; the deadline still holds.
5. Zero-step cancel → one re-run, then green → 0; zero-step cancel twice on the same run → 5; cancel with steps → 5;
   a run with three jobs where only one is a zero-step cancel → only that run is re-run; an unparsable `detailsUrl` → 5.
6. Head changes between passes → evaluates the new head; merge uses the new SHA in `--match-head-commit`.
7. Open thread → merge exit 6; wait still 0; an unresolved thread on the second page of threads → merge exit 6.
8. No protection, no ruleset, no `--expect` → exit 8 naming `--expect`; ruleset-only repository → contexts read; a 403
   without the plan text → exit 8, never "unprotected".
11. Every recorded `gh` argument list carries the `--repo` value (run from a directory of another repository).
12. A `startup_failure` run followed by a later green run of the same workflow on the same head → not red.
9. An expected check missing and a head run on `pull_request` that ended `startup_failure` → exit 5 at once naming the
   workflow. 9b: every expected check green and a `pull_request_target` startup failure → ready, named in
   `notCounted`. 9c: a `pull_request` startup failure with every expected check green → exit 5. 9d: a
   `pull_request_target` startup failure, the expected check missing, a head run in progress → waits, then ready. 9e: the
   same with nothing running → red on the second quiet pass, not the first (the 2026-12-02 case, bounded).
   8e–8g: the 404 "Required status checks not enabled" and a plan-text 403 on the rulesets read mean "none there"; a
   rulesets 403 without the plan text → exit 8.
13. A check made required during the wait → not ready (exit 4 naming it, no merge); 13b: one failed protection read
    after the first pass is counted, not a refusal. 14. Ruleset contexts on page 2 are read; full pages past the cap →
    exit 8. 15. Twelve cancelled jobs → each job read once, at most 4 at a time. 16. The first line before any read.
10. Companion: the rule line in `pull-requests.md` names the tool path that exists (a scan test that matches nothing
    passes forever).

`npm test` all green; `node tools/plan-lifecycle.mjs` clean; `npm run check` resolved.

## Growth budget

Nothing grows: no file, cache or process outlives one call; each child is killed at its ceiling.

## Build order

1. `decide()` and its unit tests (RED first). 2. The loop, the readers and the merge. 3. Rule lines and the companion
test. 4. `research/module_tools.md` row. 5. coai code round, PR, merge. 6. Promotion of `release` waits for the
owner's go (promotion reddens consumer pins); consumers get the tool with their next pin bump.

## Definition of Done

- [x] `tools/pr-gate.mjs` with exit codes as above; all the tests above pass; no `--admin` anywhere in it.
- [x] The three rule lines; the companion test.
- [x] `research/module_tools.md` has the row; this plan promoted to `research/` with its deviations.
- [x] Merged by PR (#217) with every check green; promotion of `release` asked of the owner 2026-12-03 (open).

## Changes

- 1 (agent, 2026-12-03): the 404 "Required status checks not enabled" and the plan-text 403 on the rulesets read also mean "none there".
- 2 (agent, 2026-12-03): a head `startup_failure` is red only while an expected check is missing; otherwise named as not counted (found by the live run on wsl_care #209). Second change: stop and whole-plan re-review.
- re-reviewed 2026-12-03
- 3 (reviewer, 2026-12-03, Opus judge of the re-review): only a `pull_request_target` startup failure is "not counted"; any other event stays red; with an expected check missing it is red after two quiet passes, not at once; `notCounted` in the final JSON.
- 4 (reviewer, 2026-12-03, coai code round): the expected set is read on every pass; rulesets paged; job reads deduplicated and bounded; a start line. Second change since the re-review: stop and whole-plan re-review.
- re-reviewed 2026-12-03

## Deviations

- Tests: 39, not twelve — the plan's 1–12 plus 8e–8g, 9b–9e, 13–16 (changes 1, 3, 4). Numbered as above.
- `startup_failure` (changes 2–3): the plan approved "red at once". A live run on wsl_care #209 showed main's old
  `pull_request_target` copy failing at startup on the PR that moves it; such a run is now named in `notCounted` while
  every expected check is present, and red after two quiet passes when one is missing. Any other event stays red.
- Expected set (change 4): read on every pass, not once; rulesets paged; cancelled-job reads de-duplicated, 4 at a time.
- SonarCloud on #217 flagged a `.sort()` with no compare function (fixed) and one "await in a loop" in the re-run step,
  kept on purpose: re-runs go one by one and the first failure stops them.
- CodeRabbit gave no review on #217 (free review limit reached); merged on the other checks.
- First use: the helper waited for and merged its own PR #217 (`wait` exit 5 on the Sonar failure, then `merge` exit 0).
- Not done here: promotion of `release` (waits for the owner); consumers get the tool with that pin bump.
