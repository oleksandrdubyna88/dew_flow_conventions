---
id: "common.testing"
load: "conditional"
tasks: ["implement","test","audit","policy","release"]
---
# Testing

How a test is written, run and believed. What must exist in every repository is
[scenario-tests.md](scenario-tests.md).

- .NET: never `dotnet test`; build, then run the MTP test executable
  ([../csharp/dotnet-build.md](../csharp/dotnet-build.md) § 5).
- A new or changed HTTP endpoint or its auth ships with its `.http` requests in the same commit
  ([http-contracts.md](http-contracts.md)).
- A shim on `PATH` resolves its target once, at install, outside its own folder, by real path; a runner
  bounds what a test file may start ([test-runner-bounds.md](test-runner-bounds.md)).

## Every bug fix starts with a RED test (MANDATORY)

1. Write the test that reproduces the defect, named after the guarantee a user expects.
2. Run it and watch it FAIL with the real symptom, not with a setup error.
3. Fix the code.
4. Run the test again and watch it pass.
5. Run the whole suite.
6. Report both observations: the failure message of step 2 and the pass of step 4. "Tests pass" alone is
   not evidence.

If the fix already landed: revert it, watch the test go red with the real symptom, restore it, confirm
green. Revert the line that the observable BEHAVIOUR depends on, not any line you changed: delete the
production line whose absence a user would notice, and watch THAT go red. If the test stays green, it is
at the wrong layer; move it up.

## Every feature ships with tests, in the same task

Test the happy path and the failure and edge paths that the feature adds. A feature without tests is not
done and is not committed. The summary says what was added and what the runner printed. A change with no
observable behaviour (a comment, formatting, a pure rename) needs no test: say so in the summary. If a
defect seems untestable, make it testable (extract the decision into a pure function).

## Name the guarantee

A test name says what must be true: `First_position_is_balanced_across_the_whole_matrix`, not
`Bug123Test`. When a guard exists because a plausible approach was measured and refuted, add a test named
for that approach (`The_naive_per_repeat_rotation_would_deal_two_to_one`), so that a reader sees why.

## A fixture the code REJECTS proves nothing — and it proves it in green (MANDATORY)

When the code quietly declines a fixture (a validator returns false, a lookup misses, a guard takes its
safe branch), the test passes and asserts something other than its name.

1. Build the fixture against the REAL validator: call it in the setup, or assert once that the fixture
   passes it.
2. Never guess a value that the code COMPUTES (file names, cache keys, socket paths, ids). Read it back
   from the function that computes it.
3. When a test with a hand-built fixture passes the first time, check that the subject saw what you gave
   it.
4. A file of only negative assertions ("nothing was written") needs one positive test with the same
   fixture.

## A test can only inspect what is PRESENT

A test over artefacts (assemblies in an output folder, files, rows) is only as strong as what is there.
Make the subject arrive deliberately (a test-only reference with a stated reason). Say in the test what it
does NOT prove: a check that asserts only a negative passes when its subject does not exist.

## A green suite is not evidence about a contract with TWO IMPLEMENTATIONS (MANDATORY)

When the same names are written down twice (two repositories, or two implementations in one repository),
two suites can be green while the contract is broken, because each compares its own list with itself.

1. **Enumerate, never retype.** The side that emits reads its list from the type (reflection over
   constants), so a name added without a contract entry breaks its build.
2. **One live check** runs the two sides against each other, with a running counterpart, and FAILS on
   degradation. A fallback "with a reason" is correct at run time and wrong in a test.
3. **Run that check.** A check that nobody runs catches nothing.
4. Reconciling the two lists by hand is not a fix.

## Asserting that you SENT a protective option is not testing that it protects

A test sees only your side of a delegated option: a flag given to `ssh`, a header a peer must honour, a
mode you request. Either observe the effect once, on a real counterpart, and record it beside the code; or
describe the code as sending a request, not as giving protection. Ask: what would look different if the
option did nothing? See [one-road-in.md](one-road-in.md).

## A test that repeats a list the code also holds will not notice the third entry

Derive the list from the source of truth: iterate the catalog, the exported const, the enum. When one
member is special, mark it in the source of truth (`optional: true`) and filter on that mark, so the check
stays a hard equality for all other members. For a defect that is a CLASS, the enumeration comes before
the fix and stays as a test ([one-road-in.md](one-road-in.md)).

## A structural test that matches nothing passes forever

A scan of the tree (for a forbidden call, a missing registration, a stale link) gets two tests: the
prohibition, and one that asserts the scan still finds a KNOWN instance (the sanctioned call site, the one
allowed exception). Match across lines where the code can wrap.

## A test must leave a shared store as it found it

Never make a new identity per run (a random project id, a new collection, a new database) in a store that
other runs share. Use a FIXED identity per scenario, named by the leftovers helper, or a per-run store that the run owns and removes
([test-leftovers.md](test-leftovers.md)). Assert the guarantee, not "this run created N".

## Passes alone, fails in the suite — that is a SHARED-STATE defect, never a flake (MANDATORY)

1. Do not re-run it and hope. Find what the runs share: a database, a folder, a port, a static, a clock,
   a GPU.
2. Suspect the code before the test. A test that is correct only alone often describes code that is
   correct only alone.
3. Fix the assertion to state the guarantee, not the history of the run.

## A green suite proves only the BINARIES and the configuration you ran

- Read the exit status of the compiler, not only of the runner: `tsc` writes output when it reports type
  errors.
- A failed build (a locked DLL, a refused write) leaves the old binaries, and the runner runs them. After a
  build that matters, compare the modification time of the output with the source. A suite result over a
  failed build is no result.
- Restore a file by writing it, not by copying a file whose mtime is older than the build.
- Build in place. Tests that find files from the repository root fail in a relocated build. For an
  isolated copy, extract the WHOLE repository.
- Run the whole suite in the configuration that ships. When the change touches concurrency, ordering or
  shared state, run every configuration.

## A test that reads the clock expires, and it expires green

A fixture date, checked by code that asks for today, fails on the next day with a message about the
product. Derive the fixture from now, or freeze the clock that the code reads (a fixed instant, an
injected clock) when the assertion is about time. Choose the hour too: local noon is the one hour that no
inhabited UTC offset moves into another day. When the code under test calls `DateTime.Now`, `Date.now()` or
`SystemTime::now()`, the clock must become an argument.

## A check that only runs during a release has never run

A pattern in a workflow, a condition in a deploy script, a branch of a cron job: extract it and run it in
the ordinary suite against fixtures of the real shapes (for example a real `tar` listing and a real `7z`
listing). The same applies to a version compare, date arithmetic, and each `if` whose false branch nobody
has seen.

## Starting is not working — a delivery check must USE the capability

`--version`, `--help` and a handshake prove only that a binary starts. The release job makes the
published artefact do its core work once, on each platform it builds: open the database and write a row,
serve one request that reaches storage, send one message through the real transport. Where the binary of a
platform cannot run on the runner, the skip is explicit and has a reason.

## Code you GENERATE is executed by the test, never string-matched (MANDATORY)

A page script, a generated SQL statement, a generated config: build it, run it, and assert on the RESULT.
A substring of its source is not evidence.

- **Deny by default, enforced by the harness:** a cleared environment and an explicit allowlist of
  globals; no network, no child processes, no file system except an isolated temp folder made for the test
  and removed after it; a hard timeout with cancellation, and bounds on memory and output. A generated
  endless loop must fail the test, not hang the suite.
- Where the harness cannot enforce those limits, do not execute: assert on the PARSED form (the argv array,
  the AST, the parsed config). A generated shell command usually CAN be bounded (a container, or a
  subprocess with a cleared environment, a timeout and resource limits), so it is executed. The parsed form
  is only for helpers whose output nothing runs, for artefacts with no executable form, and for limits that
  truly cannot be enforced. The test says which case applies; inconvenience is not one of them.
- Never run a generated artefact where there are secrets, network, or writable state that matters.
- Match a pattern against the smallest slice that can hold it (the handler's own body), never the whole
  composite. Prove that it has teeth: remove the thing and watch the test go red.
- A fake or harness written for this is code under test. It gets its own tests against the documented
  contract of the real API (nullability included). It may be stricter than the real thing, never more
  permissive.

## Architecture is a test, not a review comment

Layer rules are asserted in an `ArchitectureTests` that reads assembly references. A violation is a red
build. Do not relax it to make a reference convenient.

## Definition of Done

- [ ] New behaviour has tests; a fix has a test that was observed failing for the real symptom; both
      observations are in the summary.
- [ ] Test names state guarantees.
- [ ] The WHOLE suite ran on fresh binaries, in the configuration that ships (every configuration when
      the change touches concurrency, ordering or shared state). No failure was called flaky.
- [ ] Fixtures pass the real validator; computed values were read back, not guessed.
- [ ] Each tree scan has a companion test that finds a known instance.
- [ ] A contract with two implementations has ONE live check that runs the two against each other.
- [ ] No test treats a delegated option that was SENT as evidence that it works.
- [ ] Generated artefacts are executed behind a deny-by-default boundary, or asserted on their parsed
      form; never by substring.
- [ ] Each flow added in this task has its scenario test, named in `research/module_tests.md`.
