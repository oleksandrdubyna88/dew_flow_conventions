---
id: "common.development-workflow"
load: "conditional"
tasks: ["plan","implement","test"]
depends: ["common.reuse-first"]
---
# Development workflow

1. **Research and reuse first.** Look in this repository ([reuse-first.md](reuse-first.md)), then
   GitHub code search (`gh search code`), vendor docs and package registries (NuGet:
   [../csharp/nuget-packages.md](../csharp/nuget-packages.md)). Prefer a proven approach to new code.
2. **Plan** non-trivial work in `todo/` ([planning-docs.md](planning-docs.md)).
3. **TDD:** a failing test first, then the code, then refactor ([testing.md](testing.md)).
4. **Review:** re-read the full diff before you commit. Fix correctness and security first, then
   conventions. Before you ask a person to review: CI green, no conflicts, branch up to date.
5. **Commit** with conventional commits ([git-workflow.md](git-workflow.md)).
6. **Before you report done**, ask: does this change what must be true on the deployed thing?
   ([release-deploy.md](release-deploy.md)).
