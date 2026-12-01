---
id: "common.test-leftovers-baseline"
load: "conditional"
paths: ["**/{O,o}wned*","**/*{L,l}eftovers*","**/{L,l}eftovers/**","**/*{S,s}weep*","**/janitor*","raw-temp-baseline.json","**/*Fixture*.cs","**/{docker-,}compose*.{yml,yaml}","**/{globalSetup,conftest}.*",".github/workflows/**","common/test-leftovers*.md","tools/lib/owned*.mjs"]
path_tasks: ["implement","test","audit","release","policy","pr"]
---
# The `raw-temp` baseline
<!-- core:begin -->
ONE regular file, `raw-temp-baseline.json` at the root, may carry the `raw-temp` sites
(`common/test-leftovers-detail.md` §7) under a runner that makes an owned, claimed run folder.

- **Proof:** a process-wide gate before discovery refuses the run when the folder cannot be made or
  claimed or `TEMP`, `TMP`, `TMPDIR` do not name it. Each scope names a discovered proof file with the
  line `testsToDelete-baseline-proof: <root>`, a `TEMP` test, and child runs (forced folder or claim
  failure, each variable mismatched alone) that fail before discovery. No order is required. The guard
  checks the marker; the creation's reviewer the rest.
- **File:** `class` `raw-temp`; `scopes` of `root` (relative, ends in `/`, normal form, no whitespace,
  control character, `*/` or `-->`), `proof`, `guard` (`node` or `csharp`; overlapping scopes name one;
  no other guard walks the root); `entries`, a **multiset** of `file`, `sha256` of the trimmed line and
  `line` (a hint), in the most specific scope.
- **Guard:** reads it only when told to, passes a key up to its count, reports as `baseline` a stale or
  unscoped entry, a missing proof, another class, a malformed file, a symlink; judges its own scopes;
  runs in CI on every pull request.
- **Ratchet:** CI runs `--baseline-shrinks --base <target branch>` on every pull request; `--allow-create`
  only in the creation PR, while the path has no history. New keys, raised counts, new or wider scopes,
  changed proofs or guards, re-creations: refused; git errors and shallow clones fail closed. Only a
  person removes entries; at zero it goes. Never weaken the process-wide gate or its child runs.
<!-- core:end -->
