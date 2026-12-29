# Rules

Tasks are tracked as GitHub issues of the repository they concern: open an issue for each task; do not add plan or todo files to a repository.

During the work on a task, the first change to its approved plan is allowed. A change is a decision that changes the agreed scope, approach or acceptance criteria; wording fixes and choices the plan left open do not count. At the second change, stop work, revise the plan in the task's issue and get it approved again the way it was first approved, before writing more code; the revised plan counts as a new approved plan. Then estimate how much of the code written for the task the revised plan can still use, and record the estimate, its basis and the decision in the issue. More than half usable: change that code. Half or less: start again on a new branch from the default branch without copying code from the old attempt, close the old pull request, if there is one, with a link to the new one, and never force-push.

Merge a pull request when its required checks pass on the merge result with the default branch. The branch does not need to be up to date. These checks do not run test suites.

Group about five merged pull requests into each release to users (a store or a package registry). CI runs both test suites, Critical and Additional, only when a release is prepared and in the daily run described below; agents may still run tests locally while they work. Release only the version that passed them. If a test fails, fix the problem or remove the change that caused it, then run both test suites again. While fewer than five merged pull requests wait for a release but at least one does, CI runs both test suites automatically once a day on the default branch.
