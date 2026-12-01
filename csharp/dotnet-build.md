---
id: "csharp.dotnet-build"
load: "conditional"
paths: ["**/*.slnx","**/*.sln","**/Directory.Build.rsp"]
---
# `dotnet build` — bound the worker pool, because several sessions build at once

Concurrent builds cannot reuse each other's MSBuild workers; each opens its own pool.

1. The repository root has `Directory.Build.rsp` containing `-nr:false` and no `-m`. MSBuild finds it from the project being built.
2. Every `build`, `restore`, `msbuild`, `publish` and `pack` command (task, scripts, CI) has `-m:4`, or the N the repository sets. `-m` works only on the command line, not in the response file or `MSBUILDMAXCPUCOUNT`.
3. Never `-noautorsp`, `-noAutoResponse` or `/noautoresponse`: they drop `-nr:false`. To widen a CI build, pass a bigger `-m`.
4. Run `dotnet build-server shutdown` only when memory has run out: it also stops the warm compiler of other sessions.

## 5. Tests run as executables, never with `dotnet test` (MANDATORY)

Every .NET test project here is xUnit v3 on the native Microsoft Testing Platform (MTP): no
`Microsoft.NET.Test.Sdk`, no VSTest `testhost`. `dotnet test` aborts with a `testhost.deps.json` error, a
tooling mismatch and not a test result. Never run it, and never report its output as a result. Build, then
run the runner executable that the test project builds. The repository's agent instructions and its CI
workflow name the exact paths; CI runs exactly those commands, and when the two disagree, fix the workflow.

Runner flags are xUnit v3 MTP syntax, not VSTest (`--filter "FullyQualifiedName~X"` does not exist):

| Need | Flag |
|---|---|
| One test method | `--filter-method "*MyTestName*"` |
| One class | `--filter-class "*MyTests"` |
| One namespace | `--filter-namespace "Some.Tests.Area"` |
| Exclude | `--filter-not-method` / `--filter-not-class` / `--filter-not-trait` |
| List without running | `--list-tests` |
| Global timeout | `--timeout 5m` |

Done when `node <conventions>/tools/build-flags-check.mjs` and `node <conventions>/tools/adapter-check.mjs` pass at the repository root, and no test was run with `dotnet test`.
