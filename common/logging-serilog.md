---
id: "common.logging-serilog"
load: "conditional"
tasks: ["logging"]
paths: ["**/Program.cs","**/main.rs","**/*Logging*.cs","**/appsettings*.json","**/*ServiceDefaults*/**","**/*Sink*.cs","**/logging.rs"]
path_tasks: ["implement","audit"]
---
# Logging — coloured console and one file per run (MANDATORY)

Every host (web app, worker, CLI, AppHost) logs to the console in colour and to a file on disk, always.

## File

`logs/{yyyy-MM-dd}/{app}-{HH-mm-ss}-{pid}.log`: one folder per day, one file per run (time taken once, at start).

- A run past midnight continues in the next day folder as `{app}-00-00-00-{pid}.log`. Cut at the clock, not after 24 hours.
- Folder, file name and line times are UTC ([utc-timestamps.md](utc-timestamps.md)).
- `logs/` is git-ignored. The file has no colour.

## Console

- No Serilog console theme (`WriteTo.Console(theme: …)`, `SystemConsoleTheme`): it writes no colour to a redirected stdout, and an orchestrator redirects it. Use your own ANSI sink that always writes the escape codes. Colour the level, not the full line.
- Render with `MessageTemplateTextFormatter` and `{Message:lj}`, not `LogEvent.RenderMessage()` (it quotes strings).
- A host with a stdio mode writes console logs to stderr; stdout carries the protocol.
- Line: `[HH:mm:ss LVL] {SourceContext}: message {Properties}`. Every event has the app name and the pid.

## Levels

From `appsettings.json` under `Serilog:` (Rust: `RUST_LOG`), never from code. Floor `Information`; `Microsoft.AspNetCore` and `System.Net.Http.HttpClient` at `Warning`.

## Hosts

- Each code path that builds a `ServiceCollection` or a host, CLI verbs included, wires both sinks. Never `.AddLogging()` with no providers, or a `NullLoggerFactory`, in production code.
- Configure the logger before `Build()`. Wrap the run in `try/catch/finally` with `Log.CloseAndFlush()`.
- C#: exactly one logging extension per repository, in `<Repo>.ServiceDefaults`, called first after the builder is created. Nothing else configures Serilog. Shape: `AddDewFlowLogging(this IHostApplicationBuilder builder, string appName, bool consoleToStdErr = false)`.
- The sink code is copied per repository. A fix in one copy goes to all copies in the same task.
- Rust: `tracing` with the same contract: stdout layer with `.with_ansi(true)`, file layer without ANSI, same path, midnight segment, floor and retention.
- A library never configures logging. It takes `ILogger<T>`.

## Retention

Each repository names its `logs/` retention owner: the host deletes day folders older than 14 days at startup (default; best effort, logged), or an operator job named in the README. The same applies to each folder a host appends to. A folder that a consumer drains (a spool) is pruned by that consumer, and the writer says so.

## Never

- `Console.WriteLine` for a log.
- A rolling-by-day file sink: it merges runs. The midnight segment splits one run and never joins two.

## Definition of Done

- [ ] C#: one logging extension, called by every host before `Build()`; every container wired.
- [ ] Colour from your own ANSI sink, visible in the Aspire dashboard.
- [ ] Two runs make two files; past midnight, a `00-00-00` file with the same pid.
- [ ] Levels in config; stdio console on stderr; `logs/` git-ignored; retention owner named.
