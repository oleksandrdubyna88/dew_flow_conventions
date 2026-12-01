# dew_flow_conventions — shared Claude Code and Codex rules

One canonical body per rule; its applicability sits in its YAML frontmatter. `AGENTS.md` sends both agents to
[ENTRY.md](ENTRY.md). This is advisory instruction delivery, not enforcement of model behaviour.

## Commands

`npm ci --ignore-scripts`, `npm test`, `npm run check`. Selected sources:
`node tools/rules.mjs explain --repo . --task policy --file ENTRY.md`. Schema and failures:
[module_rules.md](research/module_rules.md); the tools: [module_tools.md](research/module_tools.md); onboarding:
[ROLLOUT.md](ROLLOUT.md). Before the first commit in any `dew_flow_*` tree, run that repository's own entry
procedure: its rules govern, not those of the repository the session opened in.

## Editing discipline (MANDATORY)

- Edit shared rules here only. A consumer never copies one; its own rules go in `.agents/rules` as `local.*`. Runtime
  settings stay in their host configuration; never copy a policy body into both hosts' trees.
- `main` is closed here and in every consumer that protects it: branch + PR, rebase or squash. Verify reviewer
  comments, then fix or answer them before the merge ([pull-requests.md](common/pull-requests.md)).
- Automated reports (CodeRabbit, SonarCloud, Dependabot, secret and code scanning) go to zero: verify, fix, or
  answer with a reason ([pull-requests.md](common/pull-requests.md) § *Automated reports go to zero*).
- The rule-change author owns the rollout. `release` is the approved pin: a commit on `main` reaches nobody until
  it is promoted. Promotion reaches consumers through Dependabot bump PRs that auto-merge on green; a red one is the
  rule author's to fix ([ROLLOUT.md](ROLLOUT.md) § Automatic pin updates). Urgent fixes use the same pin update.
- Promote with `gh workflow run promote-release.yml --ref main -f "sha=$SHA" -f reason="…"`: a 40-character sha on
  `main` with a green `ci`; dispatch against `main`; `reason` is required (422 without it).
- Rollback is a forward release: revert on `main`, promote the revert. Never rewind `release`. `release` is protected
  against rewind and delete, but a hand-push of a CI-green, never-merged sha is still possible;
  `tools/release-distance.mjs` fails weekly past 40 commits or 30 days.
- `pin-check` reads the pin from HEAD, so commit the bump before you run it. It fails while a pin is not at the tip
  of the ref it tracks (`submodule.<name>.branch`); `LOCAL OVERRIDE` is cured by
  `git config --unset submodule.<name>.branch`.
- Bump pinned-BY repositories last. A code-pin bump changes what that repository builds against: run its build.

## Consumers

| Repository | Kind |
|---|---|
| `dew_flow_rag_qln` | .NET |
| `dew_flow_mcp` | .NET, public |
| `dew_flow_sidecar_rust` | Rust — `csharp/` never matches; `rust/doctrine.md` is its doctrine |
| `dew_flow_benchmark` | .NET |
| `dew_flow_creds_for_devs` | .NET + TypeScript — VS Code extension over a C# broker, CLI and MCP server; `csharp/` and `typescript/` match, `rust/` never |
| `dew_flow_connect_other_ais` | .NET + TypeScript — C# AOT MCP server and VS Code extension; `csharp/` and `typescript/` match |
| `wsl_care` | mounted at `.agents/conventions` on `release`; CI runs `pin-check` and `adapter-check` |
| `dew_flow_vscode_kit` | mounted at `.agents/conventions` on `release` |
| `dew_flow_amd_r9700_tuning_ai` | bash + Python, public — vLLM tuning toolkit; mounted on `release`, test-leftovers token `r9700` |
| `dew_flow_mods` | Node + TypeScript, public — the `dew-flow-mods` plugin marketplace; mounted on `release`; its own gated `promote-release` moves its `release` |

A new repository joins with one `git submodule add` ([ROLLOUT.md](ROLLOUT.md)).

## Claude host adapter

- `CLAUDE.md` is only `@AGENTS.md` and `.claude/rules` stays empty; the resolver refuses anything else.
- Copy `settings/settings.json` → `.claude/settings.json` (keep the repository's own permissions) and every file
  under `settings/hooks/` → `.claude/hooks/`, verbatim; `tools/adapter-check.mjs` compares them.
- `load-instructions.mjs` runs the resolver `read --task inspect` at session start; without the submodule it reports
  loading INCOMPLETE and exits 0. The real task still needs its own `explain` and `read`.
- `build-flags.mjs` refuses a `dotnet build` that does not bound its MSBuild workers.
- Preserve existing settings during migration; copying permissions into Codex TOML does not give the same controls;
  never overwrite user, global or managed settings.
- An unmigrated consumer still uses its committed `CLAUDE.md` and `.claude/rules/` tree: read those until its
  migration lands, and do not run neutral-layout commands there.
