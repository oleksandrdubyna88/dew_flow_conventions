# Permanent test policy for agents

## Session tests are unrestricted.

**During coding, agents may write and run as many tests as they want, using any technique.** Read source text, inspect annotations, check CSS classes, duplicate existing tests or run every case end to end. No justification or review is required for temporary tests.

**Only the tests you keep must meet the rules below.** Before opening a PR or making the final commit, whichever comes first, move qualifying tests into Critical or Additional and delete all remaining session tests.

## Three kinds of tests, two permanent suites

- **Session · Temporary.** Any number, any technique, any level. The permanent test rules apply only if you decide to keep a test.
- **Critical · Before a release.** Put these tests in the dedicated Critical suite. CI runs this suite automatically when a release is prepared (see [RULES.md](../RULES.md)); pull requests run no test suites.
- **Additional · On demand and before a release.** Keep these in the repository outside the Critical suite. Agents decide when to run them based on the change they are making; every release runs them too.

Review every test you want to keep, including modified tests. Move qualifying cases into exactly one permanent suite. Delete the remaining session tests, temporary fixtures and debugging scripts. **A PR may add zero tests.**

## Which tests qualify for permanent use?

For each candidate, complete this sentence in plain English.

**“When \_\_\_ happens, \_\_\_ could go wrong. That would affect \_\_\_, and this test would catch it by checking \_\_\_.”**

Use a real requirement, a known incident or a plausible change. Check the expected result against an independent source such as an approved example or API contract. Copying the implementation’s output can preserve its bugs.

### Critical — a failure should block the release

Use Critical when a realistic failure could cause serious harm, or when a recurring or likely mistake would materially disrupt normal use. Look for these signals.

- **High impact.** An action runs twice, a user sees another user’s private data, data is lost or a core workflow stops. A rare but credible failure can qualify.
- **High likelihood.** Past regressions, frequent changes, retries or concurrent updates create a specific way the behavior could break again.
- **Complex decisions.** Branches interact, rule order matters or rounding changes the result. Name the combination that can go wrong and its consequences. Branch count alone proves little.

**Example.** A change to a report’s date filter could drop the last day’s records when the range ends at midnight in another time zone. A unit test puts records on both sides of the agreed boundary and checks which ones are returned. It belongs in CI.

### Additional — useful for a specific future change

Use Additional only when the risk falls below the Critical threshold and a future change would benefit from this specific check. A rare but severe risk still belongs in Critical. Name when an agent should rerun it. For example, check an optional export’s column order when editing the exporter if a mismatch only inconveniences users.

Both suites require reliable, repeatable tests. Fix unstable checks. If a serious risk is still unverified, flag the gap in the PR. If the default CI job lacks a required service, keep the test Critical and arrange a CI job with that service. Report any skipped Critical check as a coverage gap.

### What stays out of both suites?

- **No permanent tests for one-time operations.**
- A test that compares a migration's private copy of a rule, a constant or a list with the live code. A migration is a snapshot of the day it was written, and the live code may change after it. Do not write such a test, and do not report its absence as a gap.
- Tests of other tests, assertions that only repeat a mock’s configured answer, or expected values computed by the same code under test.
- File length, formatting, naming and other rules a linter or static analyzer can enforce.
- Checks that the language can add numbers or that a third-party library follows its own documentation. Test the project’s own rules, configuration or integration where it can fail.
- Private calls, trivial getters, CSS class names and similar details with no independent contract. A user being unable to reach Submit is a valid risk. A renamed CSS class alone is not.
- Tests added only to raise coverage or mutation scores. A surviving mutation is a reason to investigate.

## Keep each test at the lowest level that can catch the failure

Start with a unit test. Move to integration only if the risk depends on real components working together. Use E2E only for the part that requires the full user journey. Apply this rule to every test you leave in the PR.

| Level | What to verify in a report export | Example decision |
| --- | --- | --- |
| Unit | Cover filters, sort order, time-zone boundaries and totals directly in the code that builds the rows. | **Critical**. A wrong filter silently drops or adds rows. |
| Integration | Deliver the same export job twice through the worker and storage. Verify one stored file and one notification. | **Critical**. Retries can send the same report twice. |
| E2E | After a failed export redirects the browser, verify the user sees the detailed error message in the export history. | **Additional**. The main screen already reports failure and offers a retry. Only the extra detail in history is at risk. |

**Level and priority are separate decisions.** If a failed export could look successful, that user-facing check is Critical. Never replay every filter case in the browser.

## Design rules for permanent tests

Apply these rules to both Critical and Additional tests. Session tests remain unrestricted.

**Do not change production code solely to make a test possible.** Never expose private methods or constants, add test-only setters or parameters, or introduce special execution paths for tests. If a unit test requires a hook, use the lowest level that can exercise the real public behavior.

A design improvement is valid when production callers use it too. For example, extracting a shared date-range rule into one function can simplify every real export. Explain the design reason separately from the test.

- **Verify observable behavior.** A denied request should return the expected status and leave the protected state unchanged. Reading an annotation or searching a template for a string cannot establish that access was denied. Assertions should survive a refactor that preserves the contract.
- **Prove regression tests work.** A bug-fix test must fail for the original reason without the fix and pass with it.
- **Assert precise results.** Check the expected amount, state change or side effect. A nonempty response alone cannot establish that an export holds the right rows. Choose fixtures and assertions that tell the expected result apart from the wrong result your sentence names; a count can stay right while the wrong rows come back.
- **Keep equivalent cases compact.** Use one representative input per failure mechanism. Preserve meaningful boundaries. When the steps are identical, use one parameterized test with a named case for each distinct input and expected result.
- **Never mock the object under test.** Prefer real domain objects. Mock external dependencies only when their behavior is outside the risk being checked. Assert a call count only when the call itself matters, such as sending exactly one notification.
- **Keep tests independent.** Control time and randomness, isolate fixtures and restore shared state. Avoid sleeps and live network calls in unit tests. Wait for an observable completion signal with a bounded timeout, not a fixed delay. A race test must force the overlap it claims to test. Tests must work alone, in any order and in parallel.
- **Use the lightest environment that proves the behavior.** Start the full application only when the test needs it. Check execution time and memory use before retaining a test.

## Reassess existing tests when logic changes

Before the PR or final commit, if a change removes or simplifies logic, review every affected test in both suites, including tests that still pass. **Would this test be added to the same suite today?** A previous Critical label is no reason to keep a stripped-down test in CI.

- **Keep in Critical** if the remaining behavior still carries a risk that should block a release. Simpler code can still export the wrong rows.
- **Move to Additional** if a distinct, lower-risk check remains useful. Identify when an agent should rerun it.
- **Delete** cases for retired requirements, trivial assertions and checks fully covered elsewhere. If nothing useful remains, remove the entire test.

**Example.** A legacy export format is retired. Delete the cases for its old columns. If the simplified test now checks only the standard format and another test already covers it, delete it too. Keep the check that protects which rows are exported.

Confirm that the requirement actually changed. If a refactor accidentally dropped required behavior, fix the implementation and keep the regression check.

## Remove fully redundant tests before the PR

**If the remaining tests together catch every meaningful failure a test catches, it cannot stay.** Compare behavior across both permanent suites and all levels, including tests added in the same PR.

1. **Compare conditions and outcomes.** Look at inputs, state, boundaries and assertions. Two tests executing the same lines may detect different defects.
2. **Ask what would escape if you removed this test.** If unsure, replay a known bug or introduce a plausible fault locally and compare the suite with and without the candidate. A matching mutation score alone cannot prove equivalence.
3. **Keep the lowest effective check.** Merge unique cases into it. If an on-demand test already covers a Critical risk, move that check to CI. Do not keep a second copy.
4. **Recheck after each removal.** Two duplicates can each appear dispensable while both exist. Keep one working check and rerun the affected tests.

**Example.** Unit tests already cover each date-range boundary. Replace a browser journey per boundary with one if the only extra check is whether the error appears after a redirect. Exercising the filter along the way is fine.

## Before the PR or final commit

- [ ] Every retained test has a plausible failure, a meaningful consequence and an independently justified expected result.
- [ ] I moved each case to the lowest reliable level and kept only distinct checks at higher levels.
- [ ] I reviewed all tests affected by removed or simplified logic, including passing tests. I moved lower-risk checks to Additional and deleted obsolete cases.
- [ ] I checked both suites for full overlap, merged unique cases and removed redundant tests.
- [ ] I checked the production diff for test-only changes and removed any I found.
- [ ] Retained tests verify precise outcomes. Each new bug-fix test fails for the original reason without the fix and passes with it.
- [ ] I checked equivalent cases, mock boundaries, isolation, parallel execution and resource use for the tests I ran.
- [ ] I verified that preparing a release runs both suites and that no test is left out by automatic test discovery.
- [ ] I removed session tests and temporary artifacts, then checked the final diff and untracked files.
- [ ] I reviewed the affected Critical results and reported any failed, skipped or unverified checks. I chose which Additional tests to run for this change.

## Sources, for policy review purposes

These sources informed this approach. The two permanent suites and the review rules above are the decisions of these rules.

- [Meta · Just-in-Time Catching Test Generation](https://arxiv.org/abs/2601.22832) — finding defects during a change.
- [Ham Vocke · The Practical Test Pyramid](https://martinfowler.com/articles/practical-test-pyramid.html) — choosing levels and avoiding duplicate coverage.
- [Google · Just Say No to More End-to-End Tests](https://testing.googleblog.com/2015/04/just-say-no-to-more-end-to-end-tests.html) — when integration tests are enough.
- [Google · Mutation Testing](https://testing.googleblog.com/2021/04/mutation-testing.html) — why some mutations lead to low-value tests.
