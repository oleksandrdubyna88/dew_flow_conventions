# Architecture

Shared instruction delivery is implemented by `ENTRY.md`, root agent adapters and the
resolver in `tools/rules.mjs`. Rule bodies remain in `common/`, `csharp/`, `rust/` and
`typescript/`; each body owns its YAML applicability metadata. `tools/lib/rule-catalog.mjs`
validates and resolves that catalog using locked `yaml` and `picomatch` packages.

The consumer layout and rollout are still in progress in
[`PLAN_shared_rules_claude_codex.md`](../todo/PLAN_shared_rules_claude_codex.md).
Consumers move their project text to `.agents/PROJECT.md` and pin one submodule at
`.agents/conventions`. Host settings remain separate; the resolver never changes them.

Selection is deterministic and read-only. No model calls, generated policy copies, persistent
cache or background service are involved. Hashes cover UTF-8 text with CRLF normalized to LF,
so Windows checkout conversion does not create a false difference. See
[`module_rules.md`](module_rules.md), [`module_tools.md`](module_tools.md) (the tools that check the rules) and
[`module_tests.md`](module_tests.md).

`tools/migrate-rules.mjs` now prepares the neutral layout in an isolated consumer worktree.
`tools/smoke-rules.mjs` measures actual native-CLI source reads with bounded process ownership
and explicit incomplete results. See [module_rule_migration.md](module_rule_migration.md).
Product-specific rule discovery adapters and the six consumer PRs remain in the rollout plan.

Host hooks are delivered beside the rules, not by the resolver: `settings/settings.json` wires the hooks in
`settings/hooks/`, and `tools/adapter-check.mjs` demands their byte-identical copies in a migrated consumer. One of
them, the subagent-model guard, also reaches the user's own host settings — `tools/install-user-hook.mjs`, or the
`ensure-user-guard.mjs` session-start hook in a consumer, writes it into `~/.claude`, so it applies in every repository
on that machine. The same session start also registers the `dew-flow-mods` plugin marketplace and the `agent-models` plugin in `extraKnownMarketplaces` and `enabledPlugins` of `~/.claude/settings.json` (`lib/mods-marketplace.mjs`): the mod itself lives in the separate repository `dew_flow_mods`, Claude Code installs and updates it, and the step retires the copy the earlier installer left in `~/.claude/mods` once the engine's own install record proves the new one is there. The resolver itself still never changes host settings. See [module_rules.md](module_rules.md).
