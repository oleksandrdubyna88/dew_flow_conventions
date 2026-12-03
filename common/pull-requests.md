---
id: "common.pull-requests"
load: "conditional"
tasks: ["git","pr","release","audit"]
---
<!-- owns: coai — the code review a session must run by name before it opens a pull request -->
# Pull requests and automated checks (MANDATORY)

The commit is [git-workflow.md](git-workflow.md). A clause about a reviewer or a scanner applies
where the repository has one.

## The pull request

1. Never push to `main`, and never disable branch protection. Every change is a branch and a pull
   request, merged by rebase (or squash for a trail of fix-ups). No merge commits.
2. Run coai `review_code` over the diff before you open the pull request
   ([coai-review-gate.md](coai-review-gate.md)) and resolve every finding. A change with no diff to
   review says so in the description.
3. The pull request is yours until it is merged: every red check (also one you did not cause, such
   as a stale pin), every thread, and the merge.
4. About five minutes after you open it, read the CI checks, the reviewer's summary and every inline
   comment (`gh pr view --comments`, `gh api repos/{owner}/{repo}/pulls/{n}/comments`).
5. Verify each comment: is it accurate (does the code do that?) and right (do the repository's rules
   agree?). Then fix it on the same branch and say so in the thread, or reply with the reason,
   citing the code or the rule.
6. Resolve every thread, each with a fix or a reason. Never merge with a red check or an open thread.
   Wait for and merge a pull request with `node .agents/conventions/tools/pr-gate.mjs` (merge only through it,
   or check the same things by hand).
7. The description is the record: what was asked, what shipped, the observed test output, and the
   comments not acted on, with reasons.
8. At most three open pull requests per repository: land one before you open another. A fourth
   needs the person's agreement, asked in one sentence that names the queue; its description says
   why. Dependabot pull requests and conventions pin bumps that pass `autobump / decide` do not count
   toward the three. Each merge puts every other open branch behind `main`.
9. Cut release tags on `main` after the merge, never on a branch. Tag pushing:
   [task-lifecycle.md](task-lifecycle.md).
10. When two of your branches block each other, the one that can pass carries both changes. Say so
    in its message and close the other as applied.

## Automated reports go to zero

Each reviewer thread, scanner issue, failed quality gate, Dependabot, secret-scanning or
code-scanning alert, and red format or title check is work until its count is zero.

- Verify first: accurate, and right by the repository's rules. Fix what is both. Dismiss or resolve
  the rest only with a reason that names the code or the rule.
- If a fix would break the product (a trust boundary, an AOT limit, tests run as executables, a
  decision recorded in `research/`) or make it unusable, do not fix it to lower a number. Show the
  person the report, the code and the rule. Then the code changes with their agreement, or the rule
  changes: a suppression with a reason in the tool's configuration (`.coderabbit.yaml`, the
  SonarCloud profile or `sonar.issue.ignore.*`, the Dependabot `ignore` list) and one sentence in
  the repository's rules.
- Never weaken a test, a rule or a quality gate to make a report go away.
- Merge a Dependabot pull request when it is green and the pins allow it (FluentAssertions stays on
  7.x; Aspire packages bump as a pair); else close it with the reason. Never leave a security alert
  open because the fix is inconvenient; an alert that stays open has a reason and an owner.
- Before a release, read the counts and write them in the pull request description: open threads,
  SonarCloud's `api/issues/search`, and for `dependabot`, `secret-scanning` and `code-scanning`:
  `n=$(gh api --paginate "repos/{owner}/{repo}/<kind>/alerts?state=open&per_page=100" --jq '.[].number') && echo "$n" | wc -w || echo "n/a (read failed)"`.
  Write `n/a`, never 0, when a read fails.
- At the end of an autonomous task, read the open Dependabot, secret-scanning and code-scanning alert
  counts the same way and put them in the summary.
