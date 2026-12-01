---
id: "common.release-deploy"
load: "conditional"
tasks: ["release","deploy","dependencies"]
paths: ["POST_DEPLOY.md","**/deploy/**",".github/workflows/**"]
depends: ["common.development-workflow"]
---
# Release and deploy (MANDATORY)

- Run the `.http` contract suite before a release ([http-contracts.md](http-contracts.md)).
- The release line after a merge (tag, one push per tag, the run to verify) and the deploy order are
  in [task-lifecycle.md](task-lifecycle.md).
- A change with a caller and a server: [development-workflow.md](development-workflow.md) § *Two-sided changes*.
- Never deploy to a host that people depend on without the owner's go. Say that it is ready and what
  runs now, and let the owner decide.

## Verify the artefact, not the source

- Look inside what ships: unzip the package, grep the built output for a symbol only the new version
  has, read the binary's timestamp. An install message and `tsc --noEmit` say nothing about the
  contents. A host that holds DLLs can make a .NET build report 0 errors for files it did not copy.
- Make the build step impossible to skip: a prepublish hook, a packaging step that compiles.

## Releases for several platforms

- The publish job `needs:` the whole matrix, so one failed leg stops the release.
- After publishing, count the assets on the release itself: one per target, each expected name present.
- Never move a tag. Ship the next patch version.

## Rollback

- Publish each deployable as an immutable, versioned artefact (a registry tag never overwritten, a
  release asset) before you deploy it. `latest` and `edge` are never rollback targets.
- Keep the last three deployments retrievable, and let the rollback reach all three: a second
  rollback goes one step further back.
- A CI artifact with a retention window is not a rollback source.
- A rollback never builds. It is one command, written in the repository's release documentation.

## Self-hosted pruning

A self-hosted runner, host, registry or artefact directory gains an item per build. Prune it:

- Keep the current item plus three (the rollback depth). Best: the retention is the rollback trail.
- List every writer: images, runner workspaces, artefact and package directories, extracted
  archives, logs, backups.
- Prune by a script inside the operation that creates the item; no manual step, no hand-made cron.
- Prune only our own items, by name. Never `docker system prune -af` on a shared host.
- Never empty the shelf: if every item is a candidate, refuse and say so.
- Prune only after the new item passed its health check.

## Post-deploy checks

Every repository has `POST_DEPLOY.md` at its root: at most 12 items, run each time something ships.
A test cannot see what the environment adds: config, secrets, TLS, DNS, the proxy, migrations, the
image tag, permissions, the published version, the identity provider.

| The repository ships | "Prod" is | Run the file |
|---|---|---|
| to a server | that server | after every deploy |
| nothing yet | your own installation | at every release |
| a VS Code extension | the marketplace version and the installed `.vsix` contents | after every publish |
| a package | the published artefact, as a consumer gets it | after every publish |

The file has a `Target:` line, a `Last verified: <date> · <target> · <version>` stamp (a record of
what you saw run, so a moving value is correct here) and a table
`| # | What a person loses if this is broken | Check | Auto |`.

- An item needs both: (1) if it breaks, a person loses what they came for; (2) it can differ between
  the machine that built it and the machine that runs it.
- A 13th item enters only with the removal of a named weaker one, in the same edit; the commit says
  which and why.
- Never remove an item because a test covers it. Remove it only when the feature is gone or the
  failure cannot happen for a stated structural reason.
- After every task and bug, ask: does this change what must be true on the deployed thing, and would
  a green build hide it? If yes, add an item.
- Each item that can be a command is one: `curl`, a CLI call, a marketplace query, an `unzip -p`
  with `grep`. Where `.http` files exist, reuse their `# @prod` requests; do not restate them. Mark
  the rest `manual`.
- Each command gets the target as the exported `$TARGET`, never pasted into its text, and runs under
  a timeout that kills its process tree.
- In Node checks, set `process.exitCode`. `process.exit()` in an async callback crashes on Windows
  and reads as a failed check.
- Escape a pipe in a table cell as `\|`.
- [`tools/post-deploy-check.mjs`](../tools/post-deploy-check.mjs) checks the file's shape in CI;
  with `--target <value>` it runs the items after a deploy.
- Never mark an item verified that you did not watch run. Never send a mutating request to a live
  target. Never report a deploy as done with the file unrun.

## Every shipped platform is tested on each pull request (MANDATORY)

A platform that is built only in the release workflow is untested. Each binary-and-platform pair you ship runs its tests in pull-request CI.

- The only allowed narrowing is a written mapping, in the workflow file next to the matrix, from each shipped binary-and-platform pair to the components tested for it. Leave a component out only if it cannot affect that binary.
- A path filter covers every path that can affect the binary, shared code included. If it cannot, run the job with no filter.
- Read the runner price for your own account: public repositories get macOS runners free.
