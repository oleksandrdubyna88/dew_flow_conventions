---
id: "common.task-lifecycle"
load: "conditional"
tasks: ["inspect","audit","plan","implement","docs","policy","test","git","pr","release","deploy","dependencies","http","gpu","benchmark","logging","storage","ui"]
---
# A task is a worktree, a branch, a pull request and a delivery (MANDATORY)

## 1. One task, one worktree, one branch

Before the first edit — also for a small change — create a worktree outside the repository with a branch named
for the change, and do every step of the task in it. Never edit in the main checkout: other agents use it.

```bash
git -C <main-checkout> fetch origin -q
git -C <main-checkout> worktree add <path> -b <type>/<short-name> origin/main
```

After the merge, in the same task (a worktree left behind blocks `gh pr merge --delete-branch`):

```bash
git -C <main-checkout> worktree remove <path>
git -C <main-checkout> worktree prune
git -C <main-checkout> branch -D <type>/<short-name>
```

## 2. The pull request is yours until it is merged

Its description, every red check (also one you did not cause), every reviewer comment (verify it against the code
and the rules, then fix or answer it and resolve the thread) and the merge. You merge it — never with a red check
or an open thread. How: [pull-requests.md](pull-requests.md).

## 3. After the merge, deliver

The first of these that applies:

1. **A release line exists** (a tag shape, a workflow, a published artefact): cut the release. A version bumped in
   a manifest is not a release; compare the newest tag and published release with the manifest first.
   - Push tags one at a time — always where a workflow triggers on them; for a release, verify each tag's run before
     you push the next.
   - Record the existing run ids before the push. Accept only a NEW run of the release workflow, on event `push`,
     for `refs/tags/<tag>`, whose head SHA is the tag's commit. Poll with a deadline; at the deadline, stop with
     a stated failure.
   - A run that failed: re-run that run. Delete and re-push a tag only with the person's go-ahead and an
     idempotent publish step. If the release job has no idempotency guard, adding that guard is the fix, not a
     faster re-push.
2. **A non-production environment exists**: deploy there, verify the result, read its logs.
3. **Exactly one environment exists**: it is production — ask the person before you deploy.
4. **Neither**: say "nothing shipped" in the summary.

Say in the summary which of these happened.
