# How to triage tests

How we put every test of one repository into the two suites of the test policy ([testing/agent-testing-policy.md](./agent-testing-policy.md)),
and what we learned. Done on a large TypeScript repository in December 2026. Use it as a recipe for another repository.

**The policy is the only judge.** No other document, habit or old test comment decides where a test goes.

## The result on one large repository

| | Before | After |
|---|---|---|
| Tests (test definitions, not `it.each` rows) | 43,364 in 3,307 files | 2,573 Critical, 14,794 Additional, 26,917 removed (740 files deleted) |
| Source-text scans | 712 tests | 150 local ESLint rules (390 scans), 87 Critical and 64 Additional tests, the rest removed |
| Checks on one pull request | 37 | 8 |
| Time to green | about 11 minutes | about 11 minutes, with less runner time |

## The steps

### 1. Make the inventory

- List every test file and every test in it with a parser (TypeScript AST), not with `grep`. Read `describe` names, `it.each` tables and existing tags.
- Cut the list into batches of about 50 files (68 batches here). Keep a file whole in one batch.
- Write everything to disk (JSON lines per batch). The agents and the merge step read files, never the chat.

### 2. Scouts judge each test

- One **scout** agent per batch (we used Sonnet). For each test it writes one record: `verdict` (critical, additional, remove, lint),
  the policy sentence ("When ___ happens, ___ could go wrong ..."), the evidence (file and line), `redundant_with` for a duplicate,
  `rerun_when` for an Additional test, and its confidence.
- Give the scout the policy file and a short brief. Do not give it your own opinion of the batch.

### 3. A judge checks every scout

- One **judge** agent per batch (we used Opus) checks every verdict against the code and the policy, and changes what is wrong.
- A judge changed about 1 verdict in 10. Most changes: a "Critical" that only pins text, and an "Additional" that guards a rare but severe risk.

### 4. Check across the batches

- A removal "redundant with X" must end at a test that **stays**. Follow the chains: A says B, B says C, and C is removed too. Then nothing is left.
  A program finds these chains; an Opus judge decides each flagged case.
- Look for the same check in two batches, because a scout sees only its own batch.

### 5. Dead code needs two reviewers

- Production code that only removed tests used is a candidate for deletion (687 candidates here).
- Delete it only when **two independent Opus reviewers** agree that it is really dead. Watch for users that a search does not find:
  a route or page file, a dynamic `import()`, a script that loads a file by path, a workflow step, a name built from a string.

### 6. Triage what master added meanwhile

- Master does not wait. After the main run we moved the branch to the new master (288 commits later) and triaged the 1,506 new tests the same way.
- Tests that were renamed or deleted on master are dropped from the record.

### 7. Apply the verdicts

- Workers (Sonnet) edit the test files and reviewers (Opus) check the edits. Keep a record of every verdict in the repository (`research/test-triage/`).
- **Marks:** Vitest tags `critical` and `additional`, with strict tags, so a typo fails the run. One mark for a whole file: `// @module-tag <mark>` on its first line.
  Otherwise put `{ tags: ["<mark>"] }` on each test. Never combine a file mark with a test mark: the test then has both.
- **node:test** (the sandbox worker): `critical` and `additional` options, which give `{ only: true }` to the selected mark; the runner always passes `--test-only`.

### 8. Make CI select only Critical

- CI must select the tests marked `critical` (`--tags-filter=critical`). "Run everything that is not Additional" is the wrong rule:
  a new test with no mark would run in CI without a decision.
- A test with no mark runs nowhere until it is triaged. That is a known gap: triage new tests regularly.
- CI must not even **load** a file without a Critical test (we read the marks from the file text). Loading costs time and can fail on its own.
  The node:test runner must filter its file list by mark too, because `--test-only` filters only after it loads every file.
- Every Additional test needs a command that runs it (`npm run test:additional`, and one per special config, for example nginx).

### 9. Source-text scans: lint or test

- A scan that reads source text is not a behaviour test. If one file is enough to judge it, make it a **local ESLint rule**.
  The rule must read only that one file, or the lint cache gives old results.
- A scan that cannot be a one-file rule (YAML, shell, Markdown, two files at once) is a test like any other: triage it Critical or Additional, or remove it.
- The pre-commit hook must check **only what the commit changes**: eslint on the staged files, the type check only with a staged `.ts` file,
  knip only with a staged code file. Count deleted files too. A docs-only commit runs nothing.

### 10. Rebalance CI

- Measure each job: setup (checkout, `npm ci`, database, build download) and test time apart. Two jobs of 5 minutes become about 7 minutes in one job, not 10,
  because the setup is paid once.
- Combine every job that is shorter than about 4 minutes with another one. Cut shards to fit the smaller suite (database 12 to 4, pure 3 to 1, worker 4 jobs to 1 job for both Node versions).
- Before you rename or merge a job, search for every reader of the job names: the deploy gate, required checks, kit profiles, timing tools.

## Problems we found

- **Usage limits stop long runs.** A weekly limit stopped the run after 56 of 68 batches. A workflow that caches each finished agent could resume without doing the work twice.
- **Kept tests used state from removed tests.** 7 kept tests needed rows that a removed test in the same file made first. Each kept test must make its own state.
- **New order shows hidden bugs.** Fewer shards changed the test order. One test checked that an output did not contain the number of a database id, and failed when the id was 20.
- **A file mark plus a new test.** Master added tests to files that had one file-level mark. Change such files to marks per test, so the new tests stay unmarked and wait for triage.
- **Lint must not need a database.** Some scans loaded modules that open a database or read secrets. They are not lint; they are tests.
- **"No database" is not the same as "no environment".** A scan that loads the app config needs the secrets, so it cannot run in the pure list.
- **Whole-tree scans are slow.** In CI, scans that read the whole source tree took most of the pure list time (loading 115 s, testing 66 s).
- **The deploy gate read job names.** Combining CI jobs broke its "this run was in code mode" proof. It now reads the name of a step that runs only in code mode.
- **Hidden copies of CI facts.** A dev-flow profile still expected 12 shards and named deleted guard tests, and broke without a sign. Search the whole repository for job names and shard counts.
- **Tests of the CI shape.** Four test files pinned job names and steps of the workflows. They only slowed every CI change, and the owner deleted them.
- **Agents keep useless tests when told only "Critical or Additional".** The judge found 65 tests that the policy keeps out of both suites (prompt text pins, tests of tests, repeats, one-time splits). Ask for "remove" as a third answer.
- **What counts as a test.** The triage counted test definitions; Vitest counts every `it.each` row. Say which unit a number is in.
- **Docs-only pull requests.** Skipping the suite on a docs-only change saves time but goes against "CI runs the Critical suite on every PR". Decide it on purpose.

## Models and cost

- Scouts and workers: Sonnet. Judges, cross-batch decisions and dead-code reviewers: Opus. About 400 agents for 68 batches.
- An independent review by another model (Codex) after the CI change found 6 real problems that the main session had missed: run one before you call the work done.
