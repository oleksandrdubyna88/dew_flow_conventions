---
id: "common.test-leftovers-exemptions"
load: "conditional"
paths: ["**/{O,o}wned*","**/*{L,l}eftovers*","**/{L,l}eftovers/**","**/*{S,s}weep*","**/janitor*","raw-temp-baseline.json","**/*Fixture*.cs","**/{docker-,}compose*.{yml,yaml}","**/{globalSetup,conftest}.*",".github/workflows/**","common/test-leftovers*.md","tools/lib/owned*.mjs"]
path_tasks: ["implement","test","audit","release","policy","pr"]
---
# The `container-scoped` exemption
<!-- core:begin -->
Extends §6 (b) and §7 of `common/test-leftovers-detail.md`, and decides about `container-scoped`. Marker:
`testsToDelete-exempt: container-scoped — <what> lives and dies with <fixture or job>`.

- **A kind, not a class:** no finding is of class `container-scoped`; a malformed marker is a finding of
  class `exemption`.
- **Valid** when the §7 reason rule holds AND an owner is named: after `lives and dies with` or `live and
  die with` (any ASCII case, at a word edge), an optional article (*the*, *a*, *an*, *its*, *this*,
  *that*), then a word of two or more characters that is not an article and does not start with an
  article and punctuation. No `lock:`. The accepted and refused owners are the cases in
  `tools/leftovers-check.test.mjs`; the C# template reads the same text.
- **Clears** only `shared-store`, on its line and the next, and only the container's own teardown:
  `DROP DATABASE`, `DROP SCHEMA`, `FLUSHDB`. A line that also holds `DROP TABLE`, `TRUNCATE`, `FLUSHALL`
  or a delete-all is a reset: not cleared, and the finding names that first non-teardown hit.
- **Never clears** `ryuk-off`, `owner-blind`, `docker-run`, `docker-name`, `raw-temp`, `raw-worktree` or
  `legacy-name`: the container stays named and under the reaper (§5), its paths owned (§2).
- **The guard cannot know** that the dropped database is the container's (it reads spelling, not data
  flow); the consumer's fixture test proves the lifetime: named, under the reaper, never reused, disposed.

Never use the marker for a reset, for a store the run does not own, or for a container that is reused or
outlives its job.
<!-- core:end -->
