---
id: "common.subagent-models"
load: "conditional"
tasks: ["audit","plan","implement","docs","policy","test","git","pr","release","deploy","dependencies","http","benchmark","logging"]
---
# A subagent's type and model follow its role (MANDATORY)

Spend the strongest model where a mistake compounds, the cheaper where the next step catches it.

| Role | Model | Agent type | Does |
|---|---|---|---|
| Scout | sonnet | Explore | facts only: search, read, logs, a reproduction |
| Coder | sonnet | general-purpose | code, tests, review fixes |
| Small edit | main session or sonnet | — | one file, a small change, bounded before the first edit; in doubt, delegate |
| Judge | opus | Plan | review, design, verifying a finding or a cause, test scenarios, a coder's brief |
| Plan → epics | fable | Plan | splitting a plan into epics, naming cornerstones |
| Security judgement | fable | Plan | cryptography, authentication, authorisation |

Anything else that decides is a judge's; in doubt between Opus and Fable, Opus.

## Rules

1. **Scouts: ⌈1.5·N⌉**, N = the count the instruction gives (2→3, 3→5), each with a focus written first. A scout
   collects facts; what proposes, decides, verifies or reviews is a judge, even read-only; in doubt, a
   judge.
2. **Explore and Plan start without AGENTS.md, CLAUDE.md and git status**, so no entry procedure runs. Their brief names
   the question, files and rules to read. Read the files a scout's conclusion rests on before building on it.
3. **A coder's brief** carries the files, the change, the scenarios to pass and commands to run. A coder runs the
   entry procedure, reads a file before editing it and again after another writer's change. A bug fix starts with the
   RED test ([testing.md](testing.md)).
4. **Name the model on every launch** (the Agent tool's `model`, a Workflow's `agent()`) as `sonnet`, `opus` or `fable`
   only. A built-in agent's default varies by provider. Never set `ANTHROPIC_DEFAULT_*_MODEL`,
   `CLAUDE_CODE_SUBAGENT_MODEL` or its `_FORCE`.
5. **Effort is `high` for every model**, set in the user settings (`effortLevel`, `modelSettings.<alias>.effortLevel`),
   never per launch.
6. **Fable refuses on a limit → Opus**, and the summary says so. Haiku has no role.
7. **The summary** names agent types, models and counts.

## The guard

`settings/hooks/subagent-model.mjs` refuses a launch whose `model` is not exactly `sonnet`, `opus` or `fable` and
teaches the table on every allowed launch. It cannot see effort or whether the model fits the role.
