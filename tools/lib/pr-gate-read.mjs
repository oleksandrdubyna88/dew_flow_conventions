// pr-gate-read.mjs — the READING half of tools/pr-gate.mjs: every question the gate asks GitHub, as a function.
//
// Why a file of its own: the judgement (`decide` in pr-gate.mjs) is pure and the loop is about time; what is
// left is a dozen `gh` calls with one shape of answer. Each reader returns a VALUE, never an exception:
// `{ ok: true, value }` or `{ ok: false, reason }`. The loop decides what a failed read means; a reader never
// guesses. In particular a token that cannot read the branch protection is a failed read, never "unprotected".
//
// Every call goes through `call(args)`, made by `makeCaller`: the injected runner (default `makeProcRunner`, which
// is lib/proc.mjs `run` — exe + argv, never a shell string, and a ceiling that kills the child) with a ceiling of
// at most 60 s and never longer than the time left to the deadline. Every argument list carries the repository
// (`-R <repo>`, or the full `repos/<repo>/…` path, or for GraphQL the owner and name as variables) — never the
// current directory's repository.

import { run } from "./proc.mjs";

/** The longest one gh call may take. The deadline cuts it shorter, never longer. */
export const GH_CEILING_MS = 60_000;

/** GitHub's own words when a repository's plan has no branch protection to read (private repository, free plan). */
const PLAN_TEXT = /upgrade to github pro or make this repository public/i;

/** The two 404 answers that mean "this branch has no required status checks", not "the read failed". */
const NO_CLASSIC = /branch not protected|required status checks not enabled/i;

const FULL_SHA = /^[0-9a-f]{40}$/i;
const JOB_LINK = /\/actions\/runs\/(\d+)\/job\/(\d+)(?:[/?#]|$)/;
const RUN_PAGES = 10;
const RULE_PAGES = 10;
const THREAD_PAGES = 50;
const PER_PAGE = 100;

const fail = (reason) => ({ ok: false, reason });
const good = (value) => ({ ok: true, value });
const firstLine = (text) => String(text ?? "").trim().split("\n")[0];

/** `gh` as a function: argv in, `{code, out, err, timedOut}` out. The one place that starts a child. */
export function makeProcRunner(command = "gh", env = process.env) {
  return async (args, { timeoutMs, signal }) => {
    const r = await run(command, args, { env, timeoutMs: Math.max(1, Math.floor(timeoutMs)), signal });
    return { code: r.code, out: r.out, err: r.err, timedOut: r.timedOut, spawnFailed: r.spawnFailed, cancelled: r.cancelled };
  };
}

/** `call(args)`: the runner with a ceiling of min(60 s, time left); a thrown error or a spent deadline is a value. */
export function makeCaller(runner, now, deadlineAt, signal) {
  return async (args) => {
    const left = Math.floor(deadlineAt - now());
    if (left <= 0) return { code: -1, out: "", err: "the deadline was reached before the call", timedOut: true };
    try {
      return await runner(args, { timeoutMs: Math.min(GH_CEILING_MS, left), signal });
    } catch (error) {
      return { code: -1, out: "", err: `gh could not be run: ${firstLine(error.message)}`, timedOut: false };
    }
  };
}

export function describeFailure(result) {
  if (result.timedOut) return "gh gave no answer within its ceiling and was killed";
  if (result.spawnFailed) return "gh could not be started — is the GitHub CLI installed and on PATH?";
  return firstLine(result.err) || `gh exited ${result.code}`;
}

/** The HTTP status and message of a failed `gh api` call: the JSON body's message, else gh's own stderr line. */
function apiError(result) {
  const status = Number(/HTTP (\d{3})/.exec(result.err ?? "")?.[1] ?? 0);
  let message = "";
  try { message = String(JSON.parse(result.out).message ?? ""); } catch { message = ""; }
  return { status, message: message || firstLine(result.err) };
}

async function getJson(call, args, what) {
  const result = await call(args);
  if (result.timedOut || result.code !== 0) return { ...fail(`${what}: ${describeFailure(result)}`), result };
  try {
    return good(JSON.parse(result.out));
  } catch {
    return fail(`${what}: the answer is not JSON`);
  }
}

const branchPath = (base) => base.split("/").map(encodeURIComponent).join("/");
const contextList = (items) => items.filter((x) => typeof x === "string" && x !== "");

/** Classic protection contexts of the base branch. Only the two named "nothing to read" answers are `[]`. */
async function readClassic(call, repo, base) {
  const what = "the branch protection";
  const r = await getJson(call, ["api", `repos/${repo}/branches/${branchPath(base)}/protection/required_status_checks`], what);
  if (r.ok) return good([...contextList(r.value?.contexts ?? []), ...contextList((r.value?.checks ?? []).map((c) => c?.context))]);
  const e = r.result ? apiError(r.result) : { status: 0, message: "" };
  if (e.status === 404 && NO_CLASSIC.test(e.message)) return good([]);
  if (e.status === 403 && PLAN_TEXT.test(e.message)) return good([]);
  return fail(r.reason);
}

/** Ruleset contexts that apply to the base branch (`type: required_status_checks`), every page of rules. */
async function readRuleset(call, repo, base) {
  const what = "the branch rulesets";
  const contexts = [];
  for (let page = 1; page <= RULE_PAGES; page += 1) {
    const r = await getJson(call, ["api", `repos/${repo}/rules/branches/${branchPath(base)}?per_page=${PER_PAGE}&page=${page}`], what);
    if (!r.ok) {
      const e = r.result ? apiError(r.result) : { status: 0, message: "" };
      return page === 1 && e.status === 403 && PLAN_TEXT.test(e.message) ? good([]) : fail(r.reason);
    }
    if (!Array.isArray(r.value)) return fail(`${what}: the answer is not a list`);
    contexts.push(...r.value.filter((rule) => rule?.type === "required_status_checks")
      .flatMap((rule) => contextList((rule.parameters?.required_status_checks ?? []).map((c) => c?.context))));
    if (r.value.length < PER_PAGE) return good(contexts);
  }
  return fail(`${what}: more than ${RULE_PAGES * PER_PAGE} rules apply to one branch`);
}

/** The union of classic contexts, ruleset contexts and `--expect`. An EMPTY union is a refusal that names `--expect`. */
export async function readExpected(call, repo, base, extra) {
  const classic = await readClassic(call, repo, base);
  if (!classic.ok) return classic;
  const ruleset = await readRuleset(call, repo, base);
  if (!ruleset.ok) return ruleset;
  const union = [...new Set([...classic.value, ...ruleset.value, ...extra])].sort((a, b) => a.localeCompare(b));
  if (union.length === 0) return fail(`${repo} branch ${base} has no required checks to read; say what to expect with --expect "<check>,<check>"`);
  return good(union);
}

/** `gh pr view` of the fields the judgement needs, checked at the boundary. */
export async function readView(call, repo, pr) {
  const what = `pull request ${pr}`;
  const r = await getJson(call, ["pr", "view", String(pr), "-R", repo, "--json", "state,mergeable,headRefOid,baseRefName,statusCheckRollup"], what);
  if (!r.ok) return fail(r.reason);
  const v = r.value;
  const shaped = typeof v?.state === "string" && FULL_SHA.test(v.headRefOid ?? "") && typeof v.baseRefName === "string" && v.baseRefName !== ""
    && (v.statusCheckRollup === null || Array.isArray(v.statusCheckRollup));
  if (!shaped) return fail(`${what}: the answer lacks state, headRefOid, baseRefName or a rollup list`);
  return good({ state: v.state, mergeable: String(v.mergeable ?? ""), head: v.headRefOid.toLowerCase(), base: v.baseRefName, rollup: v.statusCheckRollup ?? [] });
}

const asRun = (r) => ({ id: r.id, workflowId: r.workflow_id, name: String(r.name ?? r.path ?? r.workflow_id), event: String(r.event ?? ""),
  runNumber: Number(r.run_number), attempt: Number(r.run_attempt ?? 1), status: String(r.status ?? ""), conclusion: String(r.conclusion ?? "") });

/** Every workflow run GitHub lists for exactly this head sha, paged (a bounded number of pages). */
export async function readRuns(call, repo, head) {
  const all = [];
  for (let page = 1; page <= RUN_PAGES; page += 1) {
    const r = await getJson(call, ["api", `repos/${repo}/actions/runs?head_sha=${head}&per_page=${PER_PAGE}&page=${page}`], "the workflow runs");
    if (!r.ok) return fail(r.reason);
    const list = r.value?.workflow_runs;
    if (!Array.isArray(list) || !Number.isSafeInteger(r.value.total_count)) return fail("the workflow runs: the answer has no run list or count");
    all.push(...list.map(asRun));
    if (list.length === 0 || all.length >= r.value.total_count) return good(all);
  }
  return fail(`the workflow runs: more than ${RUN_PAGES * PER_PAGE} runs for one head`);
}

/** Only the LATEST run per workflow and event counts: by run_number, then run_attempt. A newer run replaces an older failure. */
export function latestRuns(runs) {
  const best = new Map();
  for (const r of runs) {
    const key = `${r.workflowId}|${r.event}`;
    const held = best.get(key);
    if (held === undefined || r.runNumber > held.runNumber || (r.runNumber === held.runNumber && r.attempt > held.attempt)) best.set(key, r);
  }
  return [...best.values()];
}

/** The run and job ids a check's details URL names (`/actions/runs/<run>/job/<job>`), or null. */
export function parseJobRef(detailsUrl) {
  const m = JOB_LINK.exec(String(detailsUrl ?? ""));
  return m === null ? null : { run: m[1], job: m[2] };
}

/** One job: how many steps it ran and on which runner. Zero steps and no runner is a job that never got a machine. */
export async function readJob(call, repo, jobId) {
  const r = await getJson(call, ["api", `repos/${repo}/actions/jobs/${jobId}`], `job ${jobId}`);
  if (!r.ok) return fail(r.reason);
  if (!Array.isArray(r.value?.steps)) return fail(`job ${jobId}: the answer has no steps list`);
  return good({ steps: r.value.steps.length, runner: String(r.value.runner_name ?? "") });
}

const THREADS = "query($owner:String!,$name:String!,$number:Int!,$cursor:String){repository(owner:$owner,name:$name){pullRequest(number:$number){reviewThreads(first:100,after:$cursor){pageInfo{hasNextPage endCursor}nodes{isResolved}}}}}";

/** The number of UNRESOLVED review threads, over every page of threads. */
export async function readOpenThreads(call, repo, pr) {
  const [owner, name] = repo.split("/");
  let cursor = null;
  let open = 0;
  for (let page = 1; page <= THREAD_PAGES; page += 1) {
    const args = ["api", "graphql", "-f", `query=${THREADS}`, "-f", `owner=${owner}`, "-f", `name=${name}`, "-F", `number=${pr}`, ...(cursor === null ? [] : ["-f", `cursor=${cursor}`])];
    const r = await getJson(call, args, "the review threads");
    if (!r.ok) return fail(r.reason);
    const threads = r.value?.data?.repository?.pullRequest?.reviewThreads;
    if (!Array.isArray(threads?.nodes) || threads.nodes.some((n) => typeof n?.isResolved !== "boolean")) return fail("the review threads: the answer is not a list of threads");
    open += threads.nodes.filter((n) => !n.isResolved).length;
    if (threads.pageInfo?.hasNextPage !== true) return good(open);
    cursor = threads.pageInfo.endCursor;
    if (typeof cursor !== "string" || cursor === "") return fail("the review threads: a next page without a cursor");
  }
  return fail(`the review threads: more than ${THREAD_PAGES * PER_PAGE} threads`);
}
