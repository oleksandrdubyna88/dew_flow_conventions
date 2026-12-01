---
id: "common.test-leftovers"
load: "conditional"
tasks: ["implement","test","audit"]
---
# Test leftovers are named, owned by their run, and removed (MANDATORY)

<!-- core:begin -->
Whatever a test run, probe or measurement creates OUTSIDE its own process (a container, volume, network,
worktree, branch, temp folder, database, schema, queue) is named by one helper, owned by its run and its OS
user, removed by that run, and collected by that user's next run when this run was killed. The specification
and the token registry are `common/test-leftovers-detail.md`: read it when you write a helper, a sweep, a
guard, a fixture or a workflow that makes such a resource.

1. **Use the repository's helper** for every name, `testsToDelete-<owner>-<repo>-<what>-<id>`; never build
   one by hand. A new repository token is a row of the detail's `## Tokens` table before use.
2. **Register the cleanup as the very next statement** after the claim (`using`, `Drop`, `t.after`,
   `finally`, `trap … EXIT`), inside a hook or a test, never at module load. Teardown removes by the exact
   full name, never by the prefix, never with a variable that can be empty (`${DIR:?}`), and never throws.
   Never give the prefix to what must outlive the run.
3. **Containers:** `docker run --rm`, a prefixed `--name` and the label `testsToDelete.owner=<record>` on
   every container, volume and network you start by hand. A Testcontainers fixture keeps the reaper on.
   Drop `--rm` only under the carve-out of §5.
4. **Stores:** a run writes only to a store it owns (a per-run database, schema, queue or key prefix
   `teststodelete_<owner>_<repo>_<what>_<id>`). A store it does not own, it only reads; clearing a shared
   store needs an exemption (§6 of the detail).
5. **A child process that makes temp paths** gets an owned folder as `TMPDIR`, `TEMP` and `TMP`.
6. **Run the guard** before you call the change done; each finding names its cure. A Node consumer runs
   `node .agents/conventions/tools/leftovers-check.mjs --profile node --token <t> --identity "<row>"`
   (`research/module_tools.md`).
7. **Start-of-run sweep:** the shipped Node helper covers temp folders and worktrees only. For any other
   kind (image, volume, database, store) and in C# and Rust repositories, the repository provides its own
   (§4 of the detail).

Before a repository creates owner-form names on a machine, run `tools/sweeper-scan.mjs` there and disable
every enabled owner-blind sweeper first; until then no repository serves two users' concurrent runs there.

Never write a sweep that matches the prefix with no owner segment after it (owner-blind), or one that
deletes on age alone. The host-wide sweep is
`tools/janitor.sh`, never re-implemented (`common/test-leftovers-janitor.md`).
<!-- core:end -->
