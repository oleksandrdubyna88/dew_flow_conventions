---
id: "common.planning-docs"
load: "conditional"
tasks: ["plan","implement","docs","policy","test","git","pr","release","deploy","dependencies"]
paths: ["todo/**","research/**"]
---
# Planning docs: `todo/` is open work, `research/` is documentation

| Folder | Holds |
|---|---|
| `todo/` | Work not done yet: proposals, plans, task breakdowns |
| `research/` | The system as it is: architecture, modules, and `PLAN_*.md` files with status `IMPLEMENTED` |

## A plan

Write it as `todo/PLAN_<snake_case_topic>.md`, never as a new plan in `research/`. Line 2 or 3 is the
status:

```markdown
# PLAN — <what this achieves>

> Status: **plan only, nothing implemented yet, <YYYY-MM-DD>.** Scope: <what it touches>.
```

A plan holds the goal or symptom before any solution, verified `file:line` references, a build
order, a test plan and a Definition of Done. Its row in `todo/README.md` is committed together with
the plan.

**Changes after approval.** After approval, write each change to scope, order or decisions as one line in the plan's `## Changes` list (an existing `## Plan changes` ledger counts as that list), so a later session can count them. At the second line, stop and re-review the whole plan — and ask the owner if the plan got smaller — before more work. A stories document writes its changes in the parent's list. A finished re-review adds the line `- re-reviewed <YYYY-MM-DD>` to the list; count only the changes after the last such line. In an older `## Plan changes` ledger, its latest approved epoch is that boundary until the first `re-reviewed` line is added.

A plan document (a parent plan, or one epic's stories document) stays at 45 KB or less; past that, split off an epic
document, and split an epic too big for one stories document into two epics. A plan holds no history: its status at most two lines, each decided change one line, no "Was: …"
paragraphs; finished epics move to `research/`. Its `todo/README.md` row is one line.

**Growth budget.** A plan that adds something that grows (a table, collection, directory, cache or
spawned process) names for each one:

- its projected size at the plan's own volumes, as a computed number;
- who retires it: a window, a rollup, an eviction rule, or "kept forever, projected N GB, on X";
- what happens when it is interrupted: the sweep for stranded in-flight rows and the host that runs
  it. Every non-terminal state has a timeout. A bound defined in another plan is linked, not assumed.

**Epics and stories.**

- `## Epics` is the last section of the plan: per epic a goal, its scope, its dependencies and
  done-when, and the areas that are cornerstones (the plan names them).
- Each epic's stories are one document, `todo/PLAN_<topic>_E<n>.md`, written when the epic starts.
  It has its own status line and links its parent; the parent's epic links back. A story that is a cornerstone says so.
- A stories document is a plan to the checker: its own `todo/README.md` row and, on promotion, its
  own `research/README.md` mention. Parent and stories documents promote together.
- Do not rename existing files. Who writes each part: [subagent-models.md](subagent-models.md).

**Boundaries.** When a plan takes a slice of another, write the boundary in both plans: a table
(item · which plan builds it · the other plan's part), the order, and what is disjoint.

**Across repositories.** Name the change in the plans of both repositories. Cite the other
repository by path (`<repo> · research/architecture.md:12`), not by link, and copy the findings that
matter.

## Promotion, in the same task

At the end of each task, check whether the work finished a plan or made a status line false. If so,
promote it in that task:

1. Status: `> Status: **IMPLEMENTED, <YYYY-MM-DD>.**`, with the deviations from the plan. A deviation
   that says something is impossible names what was checked and what was not.
2. Fix the links (table below) and every `.cs` or `.md` path that cites the plan.
3. Update `todo/README.md`, and mention the plan in `research/README.md`.
4. Do the `git mv` last and commit at once, with no path arguments (`git commit -- <path>` takes the
   whole working-tree file, a peer's lines too):

```bash
$EDITOR todo/PLAN_x.md         # status, deviations, links written for the destination
$EDITOR <inbound referrers>    # case 3 links, todo/README.md, research/README.md
git mv todo/PLAN_x.md research/PLAN_x.md
git add research/PLAN_x.md <the rest>   # git mv staged the deletion and the old content
git diff --staged --stat       # only your files
git commit
```

   (In a shared tree, stage by hunk: [git-workflow.md](git-workflow.md).)
5. Run `node .agents/conventions/tools/plan-lifecycle.mjs`. It finds a missing status line, a
   finished plan in `todo/`, an unstarted plan in `research/`, a broken link between the folders, a
   `todo/README.md` table that differs from its folder, and a promoted plan that `research/README.md`
   does not mention.

| # | Link | Fix |
|---|---|---|
| 1 | The moved plan's links to plans still in `todo/` | Add `../todo/` |
| 2 | The moved plan's links to files in `research/` | Drop `../research/` |
| 3 | Links to the moved plan | From `todo/`: add `../research/`. From `research/`: drop `../todo/` |

A plan that is partly done goes where most of its value is. If it documents shipped behaviour, it
goes to `research/`, and its open phases go to a new `todo/` plan.

## Never

- A new, unimplemented plan in `research/`, or an implemented plan left in `todo/`.
- A move decided by the file name: the status line decides.
- Scratch notes or session summaries in `todo/`.
