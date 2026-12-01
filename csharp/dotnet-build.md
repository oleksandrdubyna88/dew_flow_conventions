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

Done when `node <conventions>/tools/build-flags-check.mjs` and `node <conventions>/tools/adapter-check.mjs` pass at the repository root.
