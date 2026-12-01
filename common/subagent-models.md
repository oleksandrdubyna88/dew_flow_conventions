---
id: "common.subagent-models"
load: "conditional"
tasks: ["plan","implement","test","audit","policy"]
---
# A subagent's agent type and model follow its role (MANDATORY)

Spend the strongest model where a mistake compounds and the cheaper one where the next step catches it.

## The role table

| Role | Model | Agent type | What it does |
|---|---|---|---|
| Scout | sonnet | Explore | facts only: search, read, logs, a reproduction, a file list |
| Coder | sonnet | general-purpose | code, tests, review fixes |
| Small edit | main session or sonnet | — | one file, a small change, bounded before the first edit; in doubt, delegate |
| Judge | opus | Plan | review, design, architecture, verifying a finding or a cause, test scenarios, a coder's brief |
| Plan → epics | fable | Plan | splitting a plan into epics and naming the cornerstone areas |
| Security judgement | fable | Plan | cryptography, authentication, authorisation |

A design or proposal outside the two Fable rows is a judge's. Between Opus and Fable, in doubt, Opus.

## Rules

1. **Scouts: ⌈1.5·N⌉**, where N is the count the instruction gives (a skill's "launch 2-3 agents" means 3-5
   scouts: 2→3, 3→5), each with its own focus written before launch. A scout collects facts; anything that
   proposes, decides, verifies or reviews is a judge, even when read-only. In doubt, it is a judge.
2. **Explore and Plan start without AGENTS.md, CLAUDE.md and git status**, so they run no entry procedure. Their
   brief names the question, the files, and the rule files to read. Open every file a scout's conclusion rests on
   before you build on it.
3. **A coder's brief** carries the files, the change (what and how), the scenarios to make pass and the commands
   to run. A coder runs the normal entry procedure, reads a file before it edits it, and reads it again after
   another writer touched it. A bug fix starts with the RED test ([testing.md](testing.md)).
4. **Name the model on every launch** — the Agent tool's `model` and a Workflow's `agent()` — as `sonnet`,
   `opus` or `fable` only. A built-in agent's default model depends on the provider. Never set
   `ANTHROPIC_DEFAULT_*_MODEL`, `CLAUDE_CODE_SUBAGENT_MODEL` or `CLAUDE_CODE_SUBAGENT_MODEL_FORCE`.
5. **Effort is `high` for every model**, from the user settings (`effortLevel` and
   `modelSettings.<alias>.effortLevel`), which the session self-install converges; never per launch.
6. **Fable refuses on a limit → Opus**, and the summary says so. Haiku has no role.
7. **The summary names agent types, models and counts**: "3 Explore scouts on Sonnet, 1 Plan judge on Opus".

## The guard

`settings/hooks/subagent-model.mjs` (`PreToolUse` on the Agent tool, per repository and in the user settings)
refuses a launch whose `model` is missing or is not exactly `sonnet`, `opus` or `fable`, and teaches the table on
every allowed launch. It cannot see effort or whether the model fits the role. `SUBAGENT_MODEL_GUARD=off` is only
for a harness that measures models.
