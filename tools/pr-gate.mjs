#!/usr/bin/env node
/**
 * pr-gate.mjs — wait for a pull request, and merge it only when it is safe.
 *
 *   node .agents/conventions/tools/pr-gate.mjs <wait|merge> --repo <owner/name> --pr <n>
 *        [--deadline-min 45] [--expect "<check>,<check>"] [--method squash|rebase]
 *
 * One helper, so that every repository does the same safe thing about the mistakes that cost hours when each was
 * guarded only by a note (research/2026-12-03_speed_up_study.md § 4; research/PLAN_pr_gate_helper.md is the spec):
 *   - a script saw "no checks reported" and merged an untested pull request — here an EXPECTED check that is
 *     absent is a wait, and an expected set that is empty is a refusal that names `--expect`;
 *   - a pull request with a merge conflict gets no `pull_request` run, and a waiter hung all night — here a
 *     conflict ends the run at once (exit 3) and every wait has a monotonic deadline (exit 4);
 *   - a job that never got a runner is cancelled with zero steps and needed one manual re-run — here it is
 *     re-run once, and a second zero-step cancel of the same job in the same run is red.
 *
 * EXPECTED checks are the union of the base branch's classic protection contexts, its ruleset contexts and
 * `--expect`. Only GitHub's "nothing to read" answers mean "none there": on the classic read a 404 "Branch not
 * protected" or "Required status checks not enabled", and on either read the 403 that carries the plan text. Any
 * other failed read — or an empty union — is never "none": on the first pass it refuses (exit 8), later it counts as a
 * failed poll read (three in a row: exit 8), and that pass never judges. The union is read again on every pass.
 *
 * Each pass reads the pull request, the workflow runs of its head (a run that ended `startup_failure` has no
 * job and so no check in the rollup; only the latest run per workflow and event counts) and, for a cancelled
 * check, that one job. A startup failure on `pull_request_target` (blocked by GitHub in public repositories since
 * 2026-12-02) is not counted while every expected check is present; with one missing it is red after two passes in
 * a row with nothing running. A startup failure on any other event is red like a red check. `decide` — pure, tested without a network — turns the snapshot into a verdict. `merge`
 * also reads ALL review threads, refuses an unresolved one (exit 6), and runs `gh pr merge` pinned to the head
 * it judged (`--match-head-commit`), so a push after the judgement is refused by GitHub (exit 7). It never uses
 * the administrator override and never turns on auto-merge.
 *
 * Every gh call goes through lib/proc.mjs (exe + argv, a ceiling of at most 60 s and never longer than the time
 * left, the child killed at it) and carries the repository, so the current directory's repository is never read.
 * A failed read in a poll is counted: three in a row end the run (exit 8). Nothing outlives the call.
 *
 * Exit: 0 ready / merged · 2 not open · 3 conflict · 4 deadline · 5 red · 6 open thread (merge only)
 *       7 merge refused · 8 bad input or a failed read.
 * stdout: one line per change of state, then a final line of JSON {verdict, exit, head, missing, pending, red, notCounted, reruns}.
 *
 * `gh`, the clock and the output are injected (`main`'s second argument) — that is how pr-gate.test.mjs drives
 * every verdict with no network. Importing this module runs nothing.
 */

import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { describeFailure, latestRuns, makeCaller, makeProcRunner, parseJobRef, readExpected, readJob, readOpenThreads, readRuns, readView } from "./lib/pr-gate-read.mjs";

export const EXIT = Object.freeze({ READY: 0, NOT_OPEN: 2, CONFLICT: 3, DEADLINE: 4, RED: 5, OPEN_THREAD: 6, MERGE_REFUSED: 7, BAD_READ: 8 });

const POLL_MS = 20_000;
const MAX_DEADLINE_MIN = 360;
const MAX_FAILED_READS = 3;
const MODES = ["wait", "merge"];
const METHODS = ["squash", "rebase"];
const FLAGS = ["--repo", "--pr", "--deadline-min", "--expect", "--method"];
const PASS_CONCLUSIONS = new Set(["success", "skipped", "neutral"]);
const MS_PER_MIN = 60_000;

/** What the judgement remembers between passes: the head it judged and, per run and job name, the job it re-ran. */
export const EMPTY_MEMORY = Object.freeze({ head: null, reran: Object.freeze({}) });

const firstLine = (text) => String(text ?? "").trim().split("\n")[0];
const label = (check) => (check.workflow ? `${check.workflow} / ${check.name}` : check.name);

/** A commit status's state as a check state; any other state is red. */
const STATUS_STATES = Object.freeze({ SUCCESS: "pass", PENDING: "pending", EXPECTED: "pending" });

/** The state of a finished check run from its conclusion; one the helper does not know is red. */
function finishedState(conclusion) {
  if (PASS_CONCLUSIONS.has(conclusion)) return "pass";
  if (conclusion === "cancelled") return "cancelled";
  return "red";
}

/** A rollup entry (a check run or a commit status) as one shape: `state` is pass, pending, cancelled or red. */
export function normalizeCheck(entry) {
  if (entry?.__typename === "StatusContext" || (entry?.context !== undefined && entry?.name === undefined)) {
    const s = String(entry.state ?? "").toUpperCase();
    const state = STATUS_STATES[s] ?? "red";
    return { name: String(entry.context), workflow: "", url: String(entry.targetUrl ?? ""), state, detail: s.toLowerCase() };
  }
  const conclusion = String(entry?.conclusion ?? "").toLowerCase();
  const done = String(entry?.status ?? "").toUpperCase() === "COMPLETED";
  const state = done ? finishedState(conclusion) : "pending";
  return { name: String(entry?.name), workflow: String(entry?.workflowName ?? ""), url: String(entry?.detailsUrl ?? ""), state, detail: conclusion || "no conclusion" };
}

/** A pull request that is not open, or conflicts, has an answer before any check is read. */
export function earlyVerdict(snapshot) {
  if (snapshot.state !== "OPEN") return { verdict: snapshot.state === "MERGED" ? "merged" : "closed", exit: EXIT.NOT_OPEN };
  if (snapshot.mergeable === "CONFLICTING") return { verdict: "conflict", exit: EXIT.CONFLICT };
  return null;
}

const startupText = (r) => `${r.name}: run ${r.id} (${r.event}) ended startup_failure, so it has no check`;

/**
 * The head's startup failures, split. GitHub blocks `pull_request_target` in public repositories (2026-12-02), so a
 * workflow left on it — or main's old copy on the PR that moves it — fails at startup on every PR: `soft`. A startup
 * failure on any other event is a broken workflow: `hard`, red like a red check. `running`: a head run not finished.
 */
function startupFailures(runs) {
  const latest = latestRuns(runs);
  const failed = latest.filter((r) => r.conclusion === "startup_failure");
  return {
    hard: failed.filter((r) => r.event !== "pull_request_target").map(startupText),
    soft: failed.filter((r) => r.event === "pull_request_target").map(startupText),
    running: latest.some((r) => r.status !== "completed"),
  };
}

/** Passes in a row with an expected check missing, a soft startup failure, and nothing left running; 2 → red. */
const QUIET_PASSES_FOR_RED = 2;

/** One cancelled check: red, wait, or re-run. A cancel is a re-run only if its job ran zero steps on no runner. */
function judgeCancel(check, snapshot, reran) {
  const l = label(check);
  const ref = parseJobRef(check.url);
  if (ref === null) return { kind: "red", text: `${l}: cancelled, and its link names no run and job` };
  const job = snapshot.jobs?.[ref.job];
  if (!job || job.error) return { kind: "red", text: `${l}: cancelled, and job ${ref.job} could not be read` };
  if (job.steps > 0 || job.runner !== "") return { kind: "red", text: `${l}: cancelled after it started (${job.steps} steps) — a real cancel` };
  const key = `${ref.run}|${check.name}`;
  if (reran[key] === ref.job) return { kind: "wait", text: `${l}: re-run asked, the old result is still shown` };
  if (reran[key] !== undefined) return { kind: "red", text: `${l}: cancelled again after a re-run of run ${ref.run}` };
  const run = snapshot.runs.find((r) => String(r.id) === ref.run);
  if (run && run.status !== "completed") return { kind: "wait", text: `${l}: cancelled, run ${ref.run} is still going` };
  return { kind: "rerun", run: ref.run, job: ref.job, key, name: check.name };
}

function judgeCancels(cancelled, snapshot, memory) {
  const verdicts = cancelled.map((c) => judgeCancel(c, snapshot, memory.reran));
  const asked = verdicts.filter((v) => v.kind === "rerun");
  return {
    red: verdicts.filter((v) => v.kind === "red").map((v) => v.text),
    waiting: verdicts.filter((v) => v.kind === "wait").map((v) => v.text),
    rerun: asked.filter((v, i) => asked.findIndex((o) => o.run === v.run) === i),
    memory: { head: memory.head, reran: { ...memory.reran, ...Object.fromEntries(asked.map((v) => [v.key, v.job])) } },
  };
}

/**
 * The judgement of one pass. `snapshot` is `{state, mergeable, head, base, rollup, runs, jobs}`, `expected` the
 * check names that must exist, `memory` what the last pass left. Returns `{verdict, exit, head, missing, pending,
 * red, rerun, memory}`: `exit` is null while the answer is "keep waiting"; `rerun` lists the runs to re-run now.
 */
export function decide(snapshot, expected, memory) {
  const carried = memory.head === snapshot.head ? memory : { head: snapshot.head, reran: {}, quiet: 0 };
  const base = { head: snapshot.head, missing: [], pending: [], red: [], rerun: [], notes: [], memory: carried };
  const early = earlyVerdict(snapshot);
  if (early !== null) return { ...base, ...early };
  const checks = snapshot.rollup.map(normalizeCheck);
  const startup = startupFailures(snapshot.runs);
  const red = [...checks.filter((c) => c.state === "red").map((c) => `${label(c)}: ${c.detail}`), ...startup.hard];
  if (red.length > 0) return { ...base, verdict: "red", exit: EXIT.RED, red };
  const missing = expected.filter((e) => !checks.some((c) => c.name === e || label(c) === e));
  const pendingChecks = checks.filter((c) => c.state === "pending").map(label);
  // A soft startup failure (pull_request_target) with an expected check missing: that check may still be on its way
  // (a new run queued), or may never come (the blocked copy was its only source). Red only after two passes in a row
  // with nothing running and nothing pending; until then it waits, inside the deadline.
  const quietNow = startup.soft.length > 0 && missing.length > 0 && !startup.running && pendingChecks.length === 0;
  const quiet = quietNow ? (carried.quiet ?? 0) + 1 : 0;
  if (quiet >= QUIET_PASSES_FOR_RED) return { ...base, verdict: "red", exit: EXIT.RED, missing, red: startup.soft };
  const cancels = judgeCancels(checks.filter((c) => c.state === "cancelled"), snapshot, carried);
  if (cancels.red.length > 0) return { ...base, verdict: "red", exit: EXIT.RED, red: cancels.red };
  const pending = [...pendingChecks, ...cancels.waiting];
  const waiting = missing.length > 0 || pending.length > 0 || cancels.rerun.length > 0;
  return { ...base, missing, pending, notes: startup.soft, rerun: cancels.rerun, memory: { ...cancels.memory, quiet },
    verdict: waiting ? "waiting" : "ready", exit: waiting ? null : EXIT.READY };
}

const badInput = (error) => ({ ok: false, error });

/** The command line, validated at the boundary: an unknown flag, mode or value fails and lists the legal ones. */
export function parseCli(argv) {
  let parsed;
  try {
    parsed = parseArgs({ args: argv, allowPositionals: true, strict: true, options: {
      repo: { type: "string" }, pr: { type: "string" }, "deadline-min": { type: "string", default: "45" },
      expect: { type: "string", default: "" }, method: { type: "string", default: "squash" } } });
  } catch (error) {
    return badInput(`${firstLine(error.message).replace(/\. To specify.*$/, ".")} Legal flags: ${FLAGS.join(", ")}.`);
  }
  const { values, positionals } = parsed;
  const mode = positionals[0];
  if (positionals.length !== 1 || !MODES.includes(mode)) return badInput(`the mode must be one of: ${MODES.join(", ")} (got ${positionals.join(" ") || "none"}).`);
  if (!/^[\w.-]+\/[\w.-]+$/.test(values.repo ?? "")) return badInput("--repo must be owner/name.");
  if (!/^[1-9]\d{0,9}$/.test(values.pr ?? "")) return badInput("--pr must be a pull request number.");
  const minutes = /^\d+$/.test(values["deadline-min"]) ? Number(values["deadline-min"]) : 0;
  if (minutes < 1 || minutes > MAX_DEADLINE_MIN) return badInput(`--deadline-min must be a whole number from 1 to ${MAX_DEADLINE_MIN}.`);
  if (!METHODS.includes(values.method)) return badInput(`--method must be one of: ${METHODS.join(", ")}.`);
  const expect = values.expect === "" ? [] : values.expect.split(",").map((s) => s.trim());
  if (expect.includes("")) return badInput('--expect is a list of check names, "a,b" (no empty name).');
  return { ok: true, value: { mode, repo: values.repo, pr: Number(values.pr), deadlineMin: minutes, expect, method: values.method } };
}

const record = (st, verdict, exit, d = null) => ({ verdict, exit, head: d?.head ?? st.last?.head ?? null, missing: d?.missing ?? [], pending: d?.pending ?? [], red: d?.red ?? [], notCounted: d?.notes ?? [], reruns: st.reruns });
const summary = (d) => `pr-gate: ${d.verdict} head=${d.head.slice(0, 10)} missing=[${d.missing.join(", ")}] pending=[${d.pending.join(", ")}] red=[${d.red.join("; ")}]`
  + (d.notes?.length ? ` not counted=[${d.notes.join("; ")}]` : "");
const refused = (ctx, st, reason) => { ctx.out(`pr-gate: ${reason}`); return { st, done: record(st, "refused", EXIT.BAD_READ) }; };

function readFailed(ctx, st, reason) {
  const failures = st.failures + 1;
  ctx.out(`pr-gate: read failed (${failures} of ${MAX_FAILED_READS}): ${reason}`);
  const next = { ...st, failures };
  if (failures < MAX_FAILED_READS) return { st: next, done: null };
  return { st: next, done: st.last === null ? record(next, "unread", EXIT.BAD_READ) : record(next, "read_failed", EXIT.BAD_READ, st.last) };
}

/** Job reads in flight at once: a matrix of cancelled jobs must not start one gh per job together. */
const JOB_READS_AT_ONCE = 4;

/** Read the one job of each cancelled check whose link names a job, each job once, a few at a time; a job that
 * cannot be read is `{error}`. */
async function readJobs(ctx, rollup) {
  const ids = [...new Set(rollup.map(normalizeCheck).filter((c) => c.state === "cancelled")
    .map((c) => parseJobRef(c.url)).filter((r) => r !== null).map((r) => r.job))];
  const reads = [];
  for (let i = 0; i < ids.length; i += JOB_READS_AT_ONCE) {
    const batch = ids.slice(i, i + JOB_READS_AT_ONCE);
    reads.push(...await Promise.all(batch.map(async (job) => [job, await readJob(ctx.call, ctx.opts.repo, job)])));
  }
  return Object.fromEntries(reads.map(([job, r]) => [job, r.ok ? r.value : { error: r.reason }]));
}

/** `gh run rerun <run> --failed` for each run the judgement asked for; the first that fails stops the run (exit 8). */
async function rerunAll(ctx, st, wanted) {
  let reruns = st.reruns;
  for (const w of wanted) {
    ctx.out(`pr-gate: re-running run ${w.run} (${w.name} was cancelled with zero steps)`);
    const r = await ctx.call(["run", "rerun", w.run, "--failed", "-R", ctx.opts.repo]);
    if (r.timedOut || r.code !== 0) return { failure: `re-run of run ${w.run} failed: ${describeFailure(r)}`, st };
    reruns = [...reruns, `${w.run}|${w.name}`];
  }
  return { failure: null, st: { ...st, reruns } };
}

/** Merge mode, checks ready: no unresolved thread, then `gh pr merge` pinned to the head that was judged. */
async function mergeNow(ctx, st, d) {
  const { repo, pr, method } = ctx.opts;
  const threads = await readOpenThreads(ctx.call, repo, pr);
  if (!threads.ok) return refused(ctx, st, threads.reason);
  if (threads.value > 0) {
    ctx.out(`pr-gate: ${threads.value} unresolved review thread(s); resolve each with a fix or a reason, then merge`);
    return { st, done: record(st, "open_thread", EXIT.OPEN_THREAD, d) };
  }
  const merge = await ctx.call(["pr", "merge", String(pr), "-R", repo, `--${method}`, "--match-head-commit", d.head]);
  if (merge.timedOut || merge.code !== 0) {
    ctx.out(`pr-gate: GitHub did not merge: ${firstLine(merge.err) || firstLine(merge.out) || describeFailure(merge)}`);
    return { st, done: record(st, "merge_refused", EXIT.MERGE_REFUSED, d) };
  }
  return { st, done: record(st, "merged", EXIT.READY, d) };
}

/** One pass: read, judge, act. `done` is the final record, or null to wait and look again. */
async function pass(ctx, st) {
  const { repo, pr, expect, mode } = ctx.opts;
  const v = await readView(ctx.call, repo, pr);
  if (!v.ok) return readFailed(ctx, st, v.reason);
  const early = earlyVerdict(v.value);
  if (early !== null) return { st, done: record(st, early.verdict, early.exit, { head: v.value.head }) };
  // Read on every pass, never cached: a required check added during the wait counts before the merge.
  const exp = await readExpected(ctx.call, repo, v.value.base, expect);
  // The first read refuses at once; later, one failed read (a 5xx in a 45-minute wait) counts like any poll read.
  if (!exp.ok) return st.last === null ? refused(ctx, st, exp.reason) : readFailed(ctx, st, exp.reason);
  const rn = await readRuns(ctx.call, repo, v.value.head);
  if (!rn.ok) return readFailed(ctx, st, rn.reason);
  const d = decide({ ...v.value, runs: rn.value, jobs: await readJobs(ctx, v.value.rollup) }, exp.value, st.memory);
  const line = summary(d);
  if (line !== st.line) ctx.out(line);
  const seen = { ...st, memory: d.memory, last: d, failures: 0, line };
  const acted = await rerunAll(ctx, seen, d.rerun);
  if (acted.failure !== null) return refused(ctx, acted.st, acted.failure);
  if (d.exit === null) return { st: acted.st, done: null };
  if (d.exit !== EXIT.READY || mode === "wait") return { st: acted.st, done: record(acted.st, d.verdict, d.exit, d) };
  return mergeNow(ctx, acted.st, d);
}

const finish = (ctx, rec) => { ctx.out(JSON.stringify(rec)); return rec.exit; };
const timeLeft = (ctx) => ctx.deadlineAt - ctx.now();
const deadlineRecord = (st) => (st.last === null ? record(st, "unread", EXIT.BAD_READ) : record(st, "deadline", EXIT.DEADLINE, st.last));

/** The loop: one monotonic deadline, a pass, a sleep cut to the time left. */
export async function runGate(opts, deps) {
  const deadlineAt = deps.now() + opts.deadlineMin * MS_PER_MIN;
  const ctx = { ...deps, opts, deadlineAt, call: makeCaller(deps.gh, deps.now, deadlineAt, deps.signal) };
  let st = { memory: EMPTY_MEMORY, reruns: [], last: null, failures: 0, line: "" };
  ctx.out(`pr-gate: ${opts.mode} ${opts.repo}#${opts.pr}, deadline ${opts.deadlineMin} min; reading the pull request, the protection and the runs`);
  for (;;) {
    if (deps.signal?.aborted) return finish(ctx, record(st, "cancelled", EXIT.BAD_READ));
    const step = await pass(ctx, st);
    st = step.st;
    if (step.done !== null) return finish(ctx, step.done);
    if (timeLeft(ctx) <= 0) return finish(ctx, deadlineRecord(st));
    await ctx.sleep(Math.min(POLL_MS, timeLeft(ctx)), deps.signal);
    if (timeLeft(ctx) <= 0) return finish(ctx, deadlineRecord(st));
  }
}

const sleepFor = (ms, signal) => new Promise((resolve) => {
  const timer = setTimeout(resolve, ms);
  signal?.addEventListener("abort", () => { clearTimeout(timer); resolve(); }, { once: true });
});

/** The command: parse, then run. Returns the exit code; `deps` (gh, now, sleep, out, signal) are the test seams. */
export async function main(argv, deps = {}) {
  const ctx = { out: deps.out ?? console.log, now: deps.now ?? (() => performance.now()), sleep: deps.sleep ?? sleepFor,
    gh: deps.gh ?? makeProcRunner("gh"), signal: deps.signal };
  const parsed = parseCli(argv);
  if (parsed.ok) return runGate(parsed.value, ctx);
  ctx.out(`pr-gate: ${parsed.error}`);
  return finish(ctx, record({ last: null, reruns: [] }, "bad_input", EXIT.BAD_READ));
}

// Only when run as a command. A crash is exit 8 — the gate has no default-open state.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const stop = new AbortController();
  for (const sig of ["SIGINT", "SIGTERM"]) process.once(sig, () => stop.abort());
  try {
    process.exitCode = await main(process.argv.slice(2), { signal: stop.signal });
  } catch (error) {
    console.error(`pr-gate: failed — ${firstLine(error.message)}`);
    console.log(JSON.stringify({ verdict: "crashed", exit: EXIT.BAD_READ, head: null, missing: [], pending: [], red: [], notCounted: [], reruns: [] }));
    process.exitCode = EXIT.BAD_READ;
  }
}
