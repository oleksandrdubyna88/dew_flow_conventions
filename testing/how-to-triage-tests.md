# How to triage tests

How to put every existing test of a repository into the two suites of the test policy ([testing/agent-testing-policy.md](./agent-testing-policy.md)),
or remove it.

**The policy is the only judge.** No other document, habit or old test comment decides where a test goes.

Measure the suite and the time to green before and after. Fewer tests do not make CI faster on their own; the jobs must be rebalanced too (step 10).

## The steps

### 1. Make the inventory

- List every test file and every test in it with a parser for the test language, not with a text search. Read group names, parameterized tables and existing tags.
- Decide the counting unit: one test definition, or every row of a parameterized test. Runners often count rows. Say which unit every number is in.
- Cut the list into batches of a size one agent can read in full. Keep a file whole in one batch.
- Write everything to disk, one record file per batch. The agents and the merge step read files, never the chat.

### 2. Scouts classify each test

- One **scout** agent per batch writes one record per test: `verdict` (critical, additional, remove, lint),
  the policy sentence ("When ___ happens, ___ could go wrong ..."), the evidence (file and line), `redundant_with` for a duplicate,
  `rerun_when` for an Additional test, and its confidence.
- Offer "remove" as an answer. Agents asked only "Critical or Additional" keep tests the policy keeps out of both suites:
  text pins, tests of tests, repeats, checks of one-time operations.
- Give the scout the policy file and a short brief. Do not give it your own opinion of the batch.

### 3. A judge checks every scout

- One **judge** agent per batch checks every verdict against the code and the policy, and changes what is wrong.
- The usual corrections: a "Critical" that only pins text, and an "Additional" that guards a rare but severe risk.

### 4. Check across the batches

- A removal "redundant with X" must end at a test that **stays**. Follow the chains: A says B, B says C, and C is removed too. Then nothing is left.
  A program finds these chains; a judge decides each flagged case.
- The test that stays must reach the same failure and fail on the same wrong outcome. If it lacks a deciding fixture or assertion, move that into it before the duplicate goes.
- Look for the same check in two batches, because a scout sees only its own batch.

### 5. Dead code needs two reviewers

- Production code that only removed tests used is a candidate for deletion.
- Delete it only when **two independent reviewers** agree that it is really dead. Watch for users that a search does not find:
  a route or page found by its file path, a dynamic import, a script that loads a file by path, a workflow step, a name built from a string.

### 6. Triage what the target branch added meanwhile

- The target branch does not wait. Before applying, bring the branch up to date with it and triage its new tests the same way.
- Drop the records of tests that the target branch renamed or deleted.

### 7. Apply the verdicts

- Workers edit the test files and reviewers check the edits. Keep a record of every verdict in the repository, in a location its README names.
- **Marks:** use the runner's own tags or labels, `critical` and `additional`, and make an unknown mark fail the run, so a typo cannot hide a test.
- A mark may sit on a whole file or on each test, never both on one test. In a file that keeps getting new tests, mark each test:
  a file mark silently classifies every test added later.

### 8. Make CI select only Critical

- CI must select the tests marked `critical`. "Run everything that is not Additional" is the wrong rule:
  a new test with no mark would run in CI without a decision.
- A test with no mark runs nowhere until it is triaged. Check for unmarked tests on every pull request, or at a fixed interval, and triage them.
- CI must not even **load** a file without a Critical test. Loading costs time and can fail on its own.
  If the runner filters by mark only after it loads every file, filter the file list first.
- Every Additional test needs a documented command that runs it, including one per special configuration.
- After any change to discovery, marks or shards, compare the Critical tests in the inventory with the tests CI reports as run, across all jobs. A green run can hide a dropped file.

### 9. Source-text scans: lint or test

- A scan that reads source text is not a behaviour test. If one file is enough to judge it, make it a **lint rule**.
  The rule must read only that one file, or the lint cache gives old results.
- A scan that cannot be a one-file rule (another language, two files at once) is a test like any other: triage it Critical or Additional, or remove it.
- Lint must not need a database, secrets or the application config. A scan that loads modules which do is a test.
- A scan that reads the whole source tree is slow in CI. Measure it before you keep it as a test.
- The pre-commit hook must check **only what the commit changes**: lint on the staged files, and each slower check only when a staged file can affect it.
  Count deleted files too. A docs-only commit runs nothing.

### 10. Rebalance CI

- Measure each job: setup (checkout, dependency install, services, downloads) and test time apart. Setup is paid once per job,
  so two short jobs merged into one finish sooner than the two run one after another.
- Merge jobs whose setup costs about as much as their tests. Cut shards to fit the smaller suite.
- Before you rename or merge a job or change a shard count, search the whole repository and its settings for every reader:
  required checks, deploy gates, scripts or configs that expect a number of shards, docs. A missed reader can break without a sign.

## Lessons

- **Long runs stop.** Usage limits and restarts stop a run partway. Save each finished batch, so the run resumes without doing the work twice.
- **Each kept test creates its own fixtures.** A removed test may have set up state that a kept test relied on.
- **A new order shows hidden bugs.** Fewer shards change the test order and expose tests that depend on order or on a generated ID.
- **"No database" is not "no environment".** A test that loads the app config needs its secrets too.
- **Tests of the CI shape.** Tests that pin workflow job names or steps catch no behaviour and slow every CI change. Remove them.
- **Docs-only pull requests.** Skipping the suite on a docs-only change saves time but goes against "CI runs the Critical suite on every PR". Decide it on purpose.
- **Models.** A cheaper model is enough for scouts and workers. Use a stronger one for judges, cross-batch decisions and dead-code reviewers.
- **A last independent review.** After the CI change, have a model that did not do the work review how CI now selects, loads and runs tests. Do this before you call the work done.
