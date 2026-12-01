---
id: "common.scenario-tests"
load: "conditional"
tasks: ["implement","test","audit"]
---
# Scenario tests — every repository has a harness of its own, and every flow is in it (MANDATORY)

[testing.md](testing.md) says how a test is written; this rule says what must exist, because unit suites
can be green while a route is unreachable from every client.

1. **Every repository has a scenario harness:** a suite beside the unit tests that starts the product and
   uses it, or a repository of its own that measures the product from outside, pinned by the product as a
   submodule so that a product commit names the harness commit that exercised it.
2. **It is written in the product's language,** so it uses the product's own types and entry points (a
   renamed field is a compile error), runs on the CI toolchain, and changes in the same review.
3. **A scenario is a real flow, end to end:** a request to a running server, a CLI call with real
   arguments, a tool call through the client's transport, an editor command. Test doubles only for what a
   scenario cannot have (a paid API, absent hardware, a third-party server), never for the subject.
4. **The flow list is derived** from the product's source of truth (routes, CLI verbs, tool names,
   commands), never typed. A new flow ships with its scenario in the same task; a flow not covered yet is
   recorded as `not covered` with its reason.
5. **All of it is in git:** the suite, fixtures, sample data and the exact run command.
6. **It runs on a named cadence:** in CI where it can; otherwise `research/module_tests.md` says when and
   who, and no release is cut without it.
7. **`research/module_tests.md`**, in every repository, records where the harness is (a path, or the
   harness repository and its pin, cited as a path), the run command (the same as CI's), every flow
   (`covered` with its test, or `not covered` with a reason), what the harness does NOT prove, and when it
   runs. `research/architecture.md` names the harness and any cross-repository relationship.

A harness does not replace unit tests, the `.http` suites of [http-contracts.md](http-contracts.md), or the
post-deploy checks of [release-deploy.md](release-deploy.md). A repository without one starts with
`research/module_tests.md` (the derived flow list, honestly marked) and closes the gap flow by flow,
highest traffic first.

## Never

- Never call a suite a scenario harness when it replaces the subject with a double.
- Never write the harness in a second language because it is quicker to script.
- Never mark a flow `covered` without naming its test.

## Definition of Done

- [ ] A scenario harness in the product's language drives the real product, all of it in git.
- [ ] Its flow list is derived; each flow added in this task shipped with its scenario.
- [ ] `research/module_tests.md` names the harness, the run command, every flow with its state and reason,
      what it does not prove, and when it runs.
