# Conventions

- [RULES.md](RULES.md): the rules: tasks are GitHub issues, a second change to an approved plan stops the work, the main agent thinks and talks with the person while up to six agents in total work in parallel, and full tests run before a batched release and once a day while merged work waits.
- [testing/](testing/README.md): the test rules, namely the [test policy](testing/agent-testing-policy.md) and
  [how to triage existing tests](testing/how-to-triage-tests.md).

The earlier shared rules are at the tag `conventions-final-2026-12-28`.

## Using these rules

coai reads this repository by itself: it keeps a local copy and its gate snippet tells agents to read it once per task.
A repository used without coai (a cloud session, another person) may put this line in its own `AGENTS.md`:

> Read and follow the rules in https://github.com/oleksandrdubyna88/dew_flow_conventions (RULES.md, testing/) that fit
> this project; this file wins where they disagree.
