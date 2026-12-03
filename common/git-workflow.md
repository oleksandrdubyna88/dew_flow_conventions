---
id: "common.git-workflow"
load: "conditional"
tasks: ["implement","test","docs","policy","git","pr","release","dependencies"]
---
# Git workflow: the commit

How a commit reaches `main` is [pull-requests.md](pull-requests.md). This file governs the commit.
Use the rules of the repository you commit to: if this file is not in your context, read
`.agents/conventions/common/git-workflow.md` in that tree before you stage. See [ENTRY.md](../ENTRY.md).

## Commit only your own, verified work (MANDATORY)

- Stage by path. Never use `git add -A` or `git commit -a`.
- Read `git status --short` before you commit, to know what else is there. Leave foreign changes
  unstaged and out of your message. If they are in a file you touched, say so in your summary.
- One task, one commit. Unrelated work goes in a separate commit.
- Commit only work you saw work: the build is green, the tests for the changed behaviour ran and
  passed, and you looked inside any built artefact ([release-deploy.md](release-deploy.md)).
  Report what you observed, not what you intended.
- A reference and its target go in one commit: a README row and its plan, a registration and its
  type, a call site and its method.
- Read `git diff --staged --stat` and compare the numbers with what you meant to change. Extra
  deletions mean a stale index; extra insertions mean another person's lines.

## A shared tree

A worktree per task ([task-lifecycle.md](task-lifecycle.md)) makes this rare. When the tree holds
changes that are not yours (other files included — your commit may use a type only their uncommitted
file defines):

- If you both edit a file, `git add <path>` and `git commit -- <path>` take the whole working-tree
  file, their lines too. Stage only the hunks you wrote (`git add -p` or `git apply --cached`); the
  identifiers you added help you find them.
- Call the rest "not mine". Git cannot say whose a change is: never name an owner; check
  `git worktree list` and ask everyone.
- Build and test the staged tree, the whole repository: `git archive $(git write-tree) | tar -x -C <dir>`.
  It has no `.git` and no submodule contents: run checks that read git (pin-check, adapter-check) in
  the real checkout.

If your commit took someone's work, do not revert it. Check by its sha that the commit builds (a
swept half breaks it), tell the other session what it will see, and speak only about your commits.

## Moves and merges

- `git mv` stages the old content. After you edit the moved file, `git add` the destination and
  commit at once; `R100` after an edit means the edit is missing. A plan promotion does the
  `git mv` last ([planning-docs.md](planning-docs.md)).
- A merge resolves lines, not meaning. After a merge, open the files that tools parse (a changelog a
  release slices, an index table a check compares, a manifest, a generated contract) and run their
  consumer before you commit the merge.

## Claims about state

- A "green" or "red" claim names the sha and its CI run. `git log` shows that a commit is on `main`,
  not that CI passed on it:
  `gh run list --json headSha,workflowName,conclusion --jq '.[] | select(.headSha|startswith("<sha>"))'`
- A command that pipes a check into another program and then acts on the result (`check | tail && git push`)
  starts with `set -o pipefail` in the same shell call.
- A search that finds nothing proves nothing unless the pattern could match a real instance (a call
  wrapped over two lines hides from `register('x'`). Match the identifier, then run the test that
  asserts the property.

## When verification is blocked

Do not commit silently, and do not report the work as done.

1. Write the full commit message in the chat.
2. Name the blocker and what you could not check.
3. Let the person choose: commit now, marked unverified in the message; wait about 30 minutes and
   try again; or they free the blocker and you commit if the run is green.

## Commit message

```
<type>: <description>

<optional body>
```

Types: feat, fix, refactor, docs, test, chore, perf, ci. The body states what you observed: the
suite's numbers, the artefact check, deviations from the plan. A `Co-Authored-By:` trailer for the
model is allowed; a "Generated with …" line goes in a pull request body, not in a commit.

## One version string, one build

A version identifies bytes. Each build that is installed, packaged or handed over gets its own
version, also a local build that only you installed. Never ship different bytes under a version
that already exists.
