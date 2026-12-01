---
id: "common.local-cpu-budget"
load: "conditional"
tasks: ["test","benchmark","gpu"]
paths: ["**/package.json","**/vitest.config.*","**/jest.config.*","**/playwright.config.*","**/xunit.runner.json","**/Cargo.toml","**/.cargo/config.toml","**/pyproject.toml","**/pytest.ini","**/*.slnx","**/*.sln"]
---
# Local runs — at most 8 workers, lowered priority, one GPU job (MANDATORY)

Several sessions share one machine.

## 1. At most 8 workers per local run

Set the count explicitly: `n = max(1, min(8, availableParallelism() - 1))` (Playwright: `/ 2` in place of `- 1`). The switches are exact values, so a bare 8 raises a small CI runner; if `n` cannot be computed, keep the cap out of CI. 8 is a ceiling, not a target: a suite that needs more than 8 has a timing defect.

| Runner | Where |
|---|---|
| `node --test` | `--test-concurrency=n` from a runner script |
| vitest, jest, Playwright | `maxWorkers` or `workers` in the config |
| pytest-xdist | `-n 8` in the local command; never `-n auto` or a CI `addopts` |
| xUnit v3 | `"maxParallelThreads": 8` in `xunit.runner.json`, copied by `<Content Include="xunit.runner.json" CopyToOutputDirectory="PreserveNewest" Condition="'$(CI)' != 'true'" />` |
| cargo | `-j 8` and `-- --test-threads=8` in local commands — not in `.cargo/config.toml` (CI reads it) |
| `dotnet build` | `-m:4` ([dotnet-build.md](../csharp/dotnet-build.md)) |

- The cap is per run: start test executables one after another.
- A test that pins the test script or runner arguments pins the cap too.

## 2. Lowered CPU priority

Run with `node <conventions>/tools/low-priority.mjs <command> [args...]` (BelowNormal or nice 19, inherited by children).

- A node runner script lowers itself before it spawns: `await import('./lower-priority.mjs')`.
- A package.json script that CI runs without the mount preloads `scripts/lower-priority.mjs`, a verbatim copy of `tools/templates/lower-priority-preload.mjs` with its `MOUNT` line set. Only an absent or empty mount falls back.
- No tool: `nice -n 19` (Linux, WSL); pwsh `pwsh -NoProfile -Command "(Get-Process -Id $PID).PriorityClass = 'BelowNormal'; & <command>; exit $LASTEXITCODE"`; Git Bash on Windows `nice -n 10`.
- A lowered `dotnet build|publish|pack|run` adds `--disable-build-servers`. MTP: build, then run the test executable lowered.
- A deadline that fails only lowered on a saturated machine is starvation: re-run at both priorities under the same load. Never raise a priority or a deadline to get green.
- Stop a background run by its pid (`taskkill /T /PID`, `SIGTERM`); after `kill -9` of the wrapper, `kill -- -<child pid>`.

## 3. One GPU job at a time

GPU work is embedding, reranking or a local model; tokenising is CPU work.
- Run one GPU job at a time.
- Before you start, check that the card and its queue are idle.
- Never hold the GPU across a wait for a person.

## 4. CI is exempt

The tool lowers nothing when `CI` is set. Throttle a CI job only if that runner needs it, and say why there.

## Never

`start /belownormal` (it loses the exit code), the Idle class, `SCHED_IDLE`, `systemd-run` with `CPUWeight`, or lowering after the workers started.
