---
id: "common.development-workflow"
load: "conditional"
tasks: ["plan","implement","test"]
depends: ["common.reuse-first"]
---
# Development workflow

1. **Research and reuse first.** Look in this repository ([reuse-first.md](reuse-first.md)), then
   GitHub code search (`gh search code`), vendor docs and package registries. Prefer a proven approach to new code. A new or bumped
   dependency needs its licence and publisher checked first ([dependencies.md](dependencies.md)).
2. **Plan** non-trivial work in `todo/` ([planning-docs.md](planning-docs.md)).
3. **TDD:** a failing test first, then the code, then refactor ([testing.md](testing.md)).
4. **Review:** re-read the full diff before you commit. Fix correctness and security first, then
   conventions. Before you ask a person to review: CI green, no conflicts, branch up to date.
5. **Commit** with conventional commits ([git-workflow.md](git-workflow.md)).
6. **Before you report done**, ask: does this change what must be true on the deployed thing?
   ([release-deploy.md](release-deploy.md)).

## Two-sided changes

- Tell "the other side is older" (`404`, not implemented, a version handshake) from "nothing here"
  (the peer answered, empty); the message names what to update.
- If the other side is a month old, what does my code do and what does the person see? An empty
  list, a spinner or "same as success" is a defect in your half.
- Merging is not shipping: report what is committed, what CI built (the commit), what runs (last
  deploy date) and what a user sees between. Never call a feature delivered while its server is not
  running.
