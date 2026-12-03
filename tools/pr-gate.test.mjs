#!/usr/bin/env node
/**
 * `pr-gate.mjs`'s own tests — the twelve cases of todo/PLAN_pr_gate_helper.md, numbered as the plan numbers them.
 *
 * `gh` is a FUNCTION the tests inject (`deps.gh`), so nothing here touches the network or a real repository: each
 * case builds a small "world" that answers the calls the tool makes (pr view, protection, rulesets, runs, jobs,
 * GraphQL threads, re-run, merge) and records every argument list it was given. The clock is injected too (`now`,
 * `sleep`): a fake clock that only moves when the tool sleeps or a call "takes time", so a 45-minute deadline costs
 * nothing and a hung call can be modelled exactly. `decide` is the real one.
 *
 * Case 4 has two halves, on purpose. The LOOP half injects a runner that reports `timedOut` — it proves the tool
 * hands every call a ceiling no longer than the time left, and counts a timeout as a failed read. The KILL half runs
 * a real short-lived child that sleeps past a small ceiling, through the same `makeProcRunner` the tool uses by
 * default, and proves the child is killed at the ceiling (the injected half cannot prove that: a fake never forks).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

import { EMPTY_MEMORY, EXIT, decide, main } from "./pr-gate.mjs";
import { makeProcRunner, parseJobRef } from "./lib/pr-gate-read.mjs";
import { ownedDir } from "./lib/owned.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const REPO = "example/target";
const SHA_A = "a".repeat(40);
const SHA_B = "b".repeat(40);
const PLAN_TEXT = "Upgrade to GitHub Pro or make this repository public to enable this feature.";

const ok = (value) => ({ code: 0, out: typeof value === "string" ? value : JSON.stringify(value), err: "", timedOut: false });
const refuse = (status, message) => ({ code: 1, out: JSON.stringify({ message }), err: `gh: ${message} (HTTP ${status})`, timedOut: false });
const nth = (list, i) => list[Math.min(i, list.length - 1)];

const url = (run, job) => `https://github.com/${REPO}/actions/runs/${run}/job/${job}`;
/** A check run as `gh pr view --json statusCheckRollup` prints one. */
const check = (name, conclusion, { workflow = "ci", run = 100, job = 200, status = "COMPLETED", detailsUrl } = {}) =>
  ({ __typename: "CheckRun", name, workflowName: workflow, status, conclusion, detailsUrl: detailsUrl ?? url(run, job) });
const pending = (name, options) => check(name, "", { ...options, status: "IN_PROGRESS" });
const view = (statusCheckRollup, overrides = {}) =>
  ({ state: "OPEN", mergeable: "MERGEABLE", headRefOid: SHA_A, baseRefName: "main", statusCheckRollup, ...overrides });
const wfRun = (overrides = {}) =>
  ({ id: 100, workflow_id: 1, name: "ci", event: "pull_request", run_number: 1, run_attempt: 1, status: "completed", conclusion: "success", head_sha: SHA_A, ...overrides });
const runs = (...list) => ok({ total_count: list.length, workflow_runs: list });
const threadPage = (nodes, next = null) =>
  ok({ data: { repository: { pullRequest: { reviewThreads: { pageInfo: { hasNextPage: next !== null, endCursor: next }, nodes } } } } });

/** A fake GitHub plus a fake clock; every answer may be a value or `(opts) => value` to model a call that takes time. */
function world(spec = {}) {
  let t = 0;
  const w = {
    calls: [], slept: [], n: {},
    clock: { now: () => t, advance: (ms) => { t += ms; }, sleep: async (ms) => { w.slept.push(ms); t += ms; } },
    views: [view([])], runs: [runs()], jobs: {}, threads: [threadPage([])],
    classic: ok({ contexts: ["test"], checks: [] }), rules: ok([]), merge: ok(""), rerun: ok(""),
    ...spec,
  };
  const pick = (key, list) => { const i = (w.n[key] ?? 0); w.n[key] = i + 1; return nth(list, i); };
  const route = (args) => {
    const [a, b] = args;
    const path_ = args.find((x, i) => i > 0 && args[0] === "api" && !x.startsWith("-") && args[i - 1] !== "-f" && args[i - 1] !== "-F") ?? "";
    if (a === "pr" && b === "view") return pick("view", w.views.map((v) => ok(v)));
    if (a === "pr" && b === "merge") return w.merge;
    if (a === "run" && b === "rerun") return w.rerun;
    if (path_.includes("/protection/required_status_checks")) return Array.isArray(w.classic) ? pick("classic", w.classic) : w.classic;
    if (path_.includes("/rules/branches/")) return Array.isArray(w.rules) ? pick("rules", w.rules) : w.rules;
    if (path_.includes("/actions/runs?")) return pick("runs", w.runs);
    if (path_.includes("/actions/jobs/")) return w.jobs[path_.split("/").pop()] ?? refuse(404, "Not Found");
    if (path_ === "graphql") return pick("threads", w.threads);
    return refuse(404, `unexpected call ${args.join(" ")}`);
  };
  w.gh = async (args, opts) => {
    w.calls.push({ args, timeoutMs: opts?.timeoutMs });
    const answer = route(args);
    return typeof answer === "function" ? answer(opts) : answer;
  };
  w.argv = () => w.calls.map((c) => c.args);
  return w;
}

async function drive(w, mode = "wait", flags = ["--deadline-min", "5"]) {
  const lines = [];
  const exit = await main([mode, "--repo", REPO, "--pr", "7", ...flags], {
    gh: w.gh, now: w.clock.now, sleep: w.clock.sleep, out: (line) => lines.push(line),
  });
  return { exit, lines, final: JSON.parse(lines.at(-1)), argv: w.argv() };
}

const merged = (argv) => argv.filter((a) => a[0] === "pr" && a[1] === "merge");
const reran = (argv) => argv.filter((a) => a[0] === "run" && a[1] === "rerun");

test("1. One unrelated green check with the expected CI absent waits, then exits 4 naming the missing check — and never merges", async () => {
  for (const mode of ["wait", "merge"]) {
    const w = world({ views: [view([check("lint", "SUCCESS", { job: 9 })])] });
    const r = await drive(w, mode);
    assert.equal(r.exit, EXIT.DEADLINE, mode);
    assert.deepEqual(r.final.missing, ["test"]);
    assert.equal(r.final.verdict, "deadline");
    assert.ok(w.slept.length > 0, "it waited");
    assert.deepEqual(merged(r.argv), []);
  }
});

test("2. A conflicting pull request exits 3 on the first pass, with no wait", async () => {
  const w = world({ views: [view([], { mergeable: "CONFLICTING" })] });
  const r = await drive(w);
  assert.equal(r.exit, EXIT.CONFLICT);
  assert.equal(w.slept.length, 0);
  assert.equal(r.final.verdict, "conflict");
});

test("3. A permanently empty rollup with expected checks is a deadline, never a pass", async () => {
  for (const mode of ["wait", "merge"]) {
    const w = world({ views: [view([])] });
    const r = await drive(w, mode, ["--deadline-min", "5", "--expect", "ci / test"]);
    assert.equal(r.exit, EXIT.DEADLINE, mode);
    assert.deepEqual(r.final.missing, ["ci / test", "test"]);
    assert.deepEqual(merged(r.argv), []);
  }
});

/** A world whose every gh call hangs until its ceiling, or until `consumes` ms have passed, and then reports `timedOut`. */
function hangingWorld(consumes) {
  const w = world();
  w.gh = async (args, opts) => {
    w.calls.push({ args, timeoutMs: opts.timeoutMs });
    w.clock.advance(Math.min(opts.timeoutMs, consumes));
    return { code: -1, out: "", err: "", timedOut: true };
  };
  return w;
}

test("4a. A gh call that hangs is a failed read with a ceiling of at most 60 s; three in a row end the run", async () => {
  const w = hangingWorld(Infinity);
  const r = await drive(w, "wait", ["--deadline-min", "10"]);
  assert.equal(r.exit, EXIT.BAD_READ);
  assert.equal(r.final.verdict, "unread");
  assert.ok(w.calls.length >= 1 && w.calls.every((c) => c.timeoutMs <= 60_000), "every call had a ceiling of at most 60 s");
  assert.ok(w.clock.now() <= 10 * 60_000, "the deadline held");
});

test("4b. The ceiling of a call is cut to the time left, and the sleep is cut to it too", async () => {
  const w = hangingWorld(10_000);
  const r = await drive(w, "wait", ["--deadline-min", "1"]);
  assert.equal(r.exit, EXIT.BAD_READ);
  assert.deepEqual(w.calls.map((c) => c.timeoutMs), [60_000, 30_000]);
  assert.ok(w.clock.now() <= 60_000, "never past the deadline");
});

test("4c. A real child that outlives its ceiling is killed at the ceiling (the kill half; the injected runner cannot prove it)", async () => {
  const gh = makeProcRunner(process.execPath);
  const started = Date.now();
  const result = await gh(["-e", "setTimeout(() => {}, 30000)"], { timeoutMs: 300 });
  assert.equal(result.timedOut, true);
  assert.ok(Date.now() - started < 10_000, "it did not wait for the child's own 30 s");
});

test("5a. A zero-step cancel is re-run once; the re-run going green exits 0", async () => {
  const w = world({
    views: [view([check("test", "CANCELLED", { job: 200 })]), view([pending("test", { job: 201 })]), view([check("test", "SUCCESS", { job: 201 })])],
    runs: [runs(wfRun({ conclusion: "cancelled" }))],
    jobs: { 200: ok({ steps: [], runner_name: null }) },
  });
  const r = await drive(w);
  assert.equal(r.exit, EXIT.READY);
  assert.deepEqual(reran(r.argv), [["run", "rerun", "100", "--failed", "-R", REPO]]);
  assert.equal(r.final.reruns.length, 1);
});

test("5b. A zero-step cancel of the same job name in the same run twice is red (exit 5)", async () => {
  const zero = ok({ steps: [], runner_name: null });
  const w = world({
    views: [view([check("test", "CANCELLED", { job: 200 })]), view([pending("test", { job: 201 })]), view([check("test", "CANCELLED", { job: 201 })])],
    runs: [runs(wfRun({ conclusion: "cancelled" }))],
    jobs: { 200: zero, 201: zero },
  });
  const r = await drive(w);
  assert.equal(r.exit, EXIT.RED);
  assert.equal(reran(r.argv).length, 1, "one re-run, not two");
  assert.match(r.final.red[0], /test/);
});

test("5c. A cancel that has steps is a real cancel: red, and never re-run", async () => {
  const w = world({
    views: [view([check("test", "CANCELLED")])],
    runs: [runs(wfRun({ conclusion: "cancelled" }))],
    jobs: { 200: ok({ steps: [{ name: "Set up job" }], runner_name: "GitHub Actions 7" }) },
  });
  const r = await drive(w);
  assert.equal(r.exit, EXIT.RED);
  assert.deepEqual(reran(r.argv), []);
});

test("5d. Of a run with three jobs only one a zero-step cancel, only that run is re-run, and only that job is read", async () => {
  const rollup = (testConclusion) => [
    check("build", "SUCCESS", { job: 201 }), check("test", testConclusion, { job: 202 }), check("lint", "SUCCESS", { job: 203 }),
    check("docs", "SUCCESS", { workflow: "docs", run: 300, job: 301 }),
  ];
  const w = world({
    views: [view(rollup("CANCELLED")), view(rollup("SUCCESS"))],
    runs: [runs(wfRun({ id: 100, conclusion: "cancelled" }), wfRun({ id: 300, workflow_id: 2, name: "docs" }))],
    jobs: { 202: ok({ steps: [], runner_name: "" }) },
  });
  const r = await drive(w);
  assert.equal(r.exit, EXIT.READY);
  assert.deepEqual(reran(r.argv), [["run", "rerun", "100", "--failed", "-R", REPO]]);
  const jobReads = r.argv.filter((a) => a.some((x) => String(x).includes("/actions/jobs/")));
  assert.equal(jobReads.length, 1);
  assert.ok(jobReads[0].includes(`repos/${REPO}/actions/jobs/202`));
});

test("5e. A cancelled check whose link names no run and job is red, and nothing is re-run", async () => {
  const w = world({ views: [view([check("test", "CANCELLED", { detailsUrl: "https://example.invalid/somewhere" })])] });
  const r = await drive(w);
  assert.equal(r.exit, EXIT.RED);
  assert.deepEqual(reran(r.argv), []);
});

test("5f. The old cancelled check still shown right after the re-run is waited on, not called red", async () => {
  const w = world({
    views: [view([check("test", "CANCELLED", { job: 200 })]), view([check("test", "CANCELLED", { job: 200 })]), view([check("test", "SUCCESS", { job: 201 })])],
    runs: [runs(wfRun({ conclusion: "cancelled" }))],
    jobs: { 200: ok({ steps: [], runner_name: null }) },
  });
  const r = await drive(w);
  assert.equal(r.exit, EXIT.READY);
  assert.equal(reran(r.argv).length, 1);
});

test("6. When the head changes between passes the new head is judged, and the merge pins the new sha", async () => {
  const w = world({
    views: [view([pending("test")]), view([check("test", "SUCCESS")], { headRefOid: SHA_B })],
    runs: [runs(wfRun({ head_sha: SHA_B }))],
  });
  const r = await drive(w, "merge");
  assert.equal(r.exit, EXIT.READY);
  assert.deepEqual(merged(r.argv), [["pr", "merge", "7", "-R", REPO, "--squash", "--match-head-commit", SHA_B]]);
  assert.ok(r.argv.some((a) => a.some((x) => String(x).includes(`head_sha=${SHA_B}`))), "the runs of the NEW head were read");
  assert.equal(r.final.head, SHA_B);
});

test("7a. An open review thread makes merge exit 6 and wait still exit 0", async () => {
  const green = { views: [view([check("test", "SUCCESS")])], threads: [threadPage([{ isResolved: true }, { isResolved: false }])] };
  const m = await drive(world(green), "merge");
  assert.equal(m.exit, EXIT.OPEN_THREAD);
  assert.deepEqual(merged(m.argv), []);
  const wt = await drive(world(green), "wait");
  assert.equal(wt.exit, EXIT.READY);
});

test("7b. An unresolved thread on the second page of threads is still found (exit 6)", async () => {
  const w = world({
    views: [view([check("test", "SUCCESS")])],
    threads: [threadPage(Array.from({ length: 100 }, () => ({ isResolved: true })), "CURSOR1"), threadPage([{ isResolved: false }])],
  });
  const r = await drive(w, "merge");
  assert.equal(r.exit, EXIT.OPEN_THREAD);
  const graphql = r.argv.filter((a) => a.includes("graphql"));
  assert.equal(graphql.length, 2);
  assert.ok(graphql[1].includes("cursor=CURSOR1"), "the second page was asked for with the first page's cursor");
});

test("8a. No protection, no ruleset and no --expect refuses with exit 8 and names --expect", async () => {
  const w = world({ classic: refuse(404, "Branch not protected"), views: [view([check("test", "SUCCESS")])] });
  const r = await drive(w);
  assert.equal(r.exit, EXIT.BAD_READ);
  assert.ok(r.lines.some((l) => l.includes("--expect")));
});

test("8b. A ruleset-only repository has its contexts read from the rules endpoint", async () => {
  const w = world({
    classic: refuse(404, "Branch not protected"),
    rules: ok([{ type: "required_status_checks", parameters: { required_status_checks: [{ context: "test" }] } }]),
    views: [view([])],
  });
  const missing = await drive(w, "wait", ["--deadline-min", "1"]);
  assert.equal(missing.exit, EXIT.DEADLINE, "the ruleset context is expected, and absent");
  assert.deepEqual(missing.final.missing, ["test"]);
  assert.ok(missing.argv.some((a) => a.some((x) => String(x).startsWith(`repos/${REPO}/rules/branches/main`))));
});

test("8c. A 403 without GitHub's plan text is a failed read, never 'unprotected' — even with --expect", async () => {
  const w = world({ classic: refuse(403, "Resource not accessible by personal access token"), views: [view([check("test", "SUCCESS")])] });
  const r = await drive(w, "wait", ["--deadline-min", "5", "--expect", "test"]);
  assert.equal(r.exit, EXIT.BAD_READ);
  assert.notEqual(r.final.verdict, "ready");
});

test("8d. A 403 with GitHub's plan text means no classic protection, and --expect carries the run", async () => {
  const w = world({ classic: refuse(403, PLAN_TEXT), views: [view([check("test", "SUCCESS")])] });
  const r = await drive(w, "wait", ["--deadline-min", "5", "--expect", "test"]);
  assert.equal(r.exit, EXIT.READY);
});

test("9. An expected check is missing and a head run ended startup_failure: red at once, naming the workflow", async () => {
  const w = world({
    views: [view([check("lint", "SUCCESS")])],
    runs: [runs(wfRun({ id: 500, workflow_id: 9, name: "pr · title", event: "pull_request", conclusion: "startup_failure" }))],
  });
  const r = await drive(w);
  assert.equal(r.exit, EXIT.RED);
  assert.equal(w.slept.length, 0, "no waiting until the deadline");
  assert.match(r.final.red.join("\n"), /pr · title/);
});

test("9b. Every expected check is present and green: a startup_failure of another workflow is named, never red", async () => {
  // The 2026-12-03 case: main's old pull_request_target copy still fires on the PR that moves it to pull_request,
  // and a workflow left on pull_request_target fails at startup on every PR while the required checks pass.
  const w = world({
    views: [view([check("test", "SUCCESS")])],
    runs: [runs(wfRun({ id: 500, workflow_id: 9, name: "coderabbit · request review", event: "pull_request_target", conclusion: "startup_failure" }))],
  });
  const r = await drive(w);
  assert.equal(r.exit, EXIT.READY);
  assert.deepEqual(r.final.red, []);
  assert.match(r.final.notCounted.join("\n"), /coderabbit · request review: run 500 \(pull_request_target\) ended startup_failure/);
});

test("8e. A 404 'Required status checks not enabled' means no classic contexts; --expect carries the run", async () => {
  const w = world({ classic: refuse(404, "Required status checks not enabled"), views: [view([check("test", "SUCCESS")])] });
  const r = await drive(w, "wait", ["--deadline-min", "5", "--expect", "test"]);
  assert.equal(r.exit, EXIT.READY);
});

test("8f. A ruleset read refused with GitHub's plan text means no rulesets; the classic contexts still count", async () => {
  const w = world({ rules: refuse(403, PLAN_TEXT), views: [view([check("test", "SUCCESS")])] });
  const r = await drive(w);
  assert.equal(r.exit, EXIT.READY);
});

test("8g. A ruleset read refused with a 403 WITHOUT the plan text is a failed read (exit 8), even with --expect", async () => {
  const w = world({ rules: refuse(403, "Resource not accessible by integration"), views: [view([check("test", "SUCCESS")])] });
  const r = await drive(w, "wait", ["--deadline-min", "5", "--expect", "test"]);
  assert.equal(r.exit, EXIT.BAD_READ);
});

test("9c. A startup_failure on pull_request (a broken workflow) is red even when every expected check is green", async () => {
  const w = world({
    views: [view([check("test", "SUCCESS")])],
    runs: [runs(wfRun({ id: 500, workflow_id: 9, name: "lint", event: "pull_request", conclusion: "startup_failure" }))],
  });
  const r = await drive(w);
  assert.equal(r.exit, EXIT.RED);
  assert.match(r.final.red.join("\n"), /lint: run 500 \(pull_request\)/);
});

test("9d. A pull_request_target startup_failure with the expected check missing waits while a head run is in progress", async () => {
  const blocked = wfRun({ id: 500, workflow_id: 9, name: "pr · title", event: "pull_request_target", conclusion: "startup_failure" });
  const w = world({
    views: [view([check("lint", "SUCCESS")]), view([check("lint", "SUCCESS")]), view([check("lint", "SUCCESS"), check("test", "SUCCESS")])],
    runs: [runs(blocked, wfRun({ id: 600, workflow_id: 2, status: "in_progress", conclusion: "" })), runs(blocked, wfRun({ id: 600, workflow_id: 2, status: "queued", conclusion: "" })), runs(blocked, wfRun({ id: 600, workflow_id: 2 }))],
  });
  const r = await drive(w);
  assert.equal(r.exit, EXIT.READY);
  assert.ok(w.slept.length >= 2, "it waited for the running workflow");
  assert.match(r.final.notCounted.join("\n"), /pr · title: run 500 \(pull_request_target\)/);
});

test("9e. A pull_request_target startup_failure, the expected check missing and nothing running: red on the second quiet pass, not the first", async () => {
  const w = world({
    views: [view([check("lint", "SUCCESS")])],
    runs: [runs(wfRun({ id: 500, workflow_id: 9, name: "pr · title", event: "pull_request_target", conclusion: "startup_failure" }))],
  });
  const r = await drive(w);
  assert.equal(r.exit, EXIT.RED);
  assert.equal(w.slept.length, 1, "one wait between the two quiet passes");
  assert.deepEqual(r.final.missing, ["test"]);
});


test("12. A startup_failure run replaced by a later green run of the same workflow on the same head is not red", async () => {
  const w = world({
    views: [view([check("test", "SUCCESS")])],
    runs: [runs(wfRun({ id: 500, run_number: 5, conclusion: "startup_failure" }), wfRun({ id: 600, run_number: 6, conclusion: "success" }))],
  });
  const r = await drive(w);
  assert.equal(r.exit, EXIT.READY);
});

test("13. A required check added while waiting is read on the next pass: the old set green is not ready", async () => {
  const w = world({
    classic: [ok({ contexts: ["test"], checks: [] }), ok({ contexts: ["test", "lint"], checks: [] })],
    views: [view([check("test", "PENDING", { status: "IN_PROGRESS" })]), view([check("test", "SUCCESS")])],
  });
  const r = await drive(w, "merge");
  assert.equal(r.exit, EXIT.DEADLINE);
  assert.deepEqual(r.final.missing, ["lint"]);
  assert.equal(merged(r.argv).length, 0);
});

test("13b. A protection read that fails once after the first pass is counted, not a refusal", async () => {
  const w = world({
    classic: [ok({ contexts: ["test"], checks: [] }), refuse(502, "Bad Gateway"), ok({ contexts: ["test"], checks: [] })],
    views: [view([check("test", "PENDING", { status: "IN_PROGRESS" })]), view([check("test", "PENDING", { status: "IN_PROGRESS" })]), view([check("test", "SUCCESS")])],
  });
  const r = await drive(w);
  assert.equal(r.exit, EXIT.READY);
  assert.match(r.lines.join("\n"), /read failed \(1 of 3\)/);
});

test("14. Ruleset contexts on a second page of rules are read; a full last page beyond the page cap refuses", async () => {
  const filler = Array.from({ length: 100 }, (_, i) => ({ type: "deletion", ruleset_id: i }));
  const w = world({
    classic: refuse(404, "Branch not protected"),
    rules: [ok(filler), ok([{ type: "required_status_checks", parameters: { required_status_checks: [{ context: "test" }] } }])],
    views: [view([check("other", "SUCCESS")])],
  });
  const r = await drive(w);
  assert.equal(r.exit, EXIT.DEADLINE);
  assert.deepEqual(r.final.missing, ["test"]);
  const w2 = world({ classic: refuse(404, "Branch not protected"), rules: [ok(filler)], views: [view([check("test", "SUCCESS")])] });
  const r2 = await drive(w2, "wait", ["--deadline-min", "5", "--expect", "test"]);
  assert.equal(r2.exit, EXIT.BAD_READ);
});

test("15. Many cancelled checks of one job are read once, and job reads run at most a few at a time", async () => {
  let live = 0, peak = 0;
  const slowJob = () => async () => { live += 1; peak = Math.max(peak, live); await Promise.resolve(); live -= 1; return ok({ steps: [{ name: "x" }], runner_name: "r" }); };
  const rollup = Array.from({ length: 12 }, (_, i) => check(`m${i}`, "CANCELLED", { job: 300 + i }));
  const jobs = Object.fromEntries(rollup.map((_, i) => [String(300 + i), slowJob()]));
  const w = world({ views: [view([...rollup, check("dup", "CANCELLED", { job: 300 })])], jobs });
  const r = await drive(w);
  assert.equal(r.exit, EXIT.RED);
  assert.ok(peak <= 4, `at most 4 job reads at once (saw ${peak})`);
  assert.equal(r.argv.filter((a) => String(a[1] ?? "").includes("/actions/jobs/300")).length, 1);
});

test("16. The first line names the pull request and the deadline before any read", async () => {
  const w = world({ views: [view([check("test", "SUCCESS")])] });
  const r = await drive(w);
  assert.match(r.lines[0], /^pr-gate: wait .+#7, deadline 5 min/);
});

test("11. Every gh argument list carries the --repo value, run from a directory of another repository", async (t) => {
  const elsewhere = ownedDir(t, "pr-gate");
  execFileSync("git", ["init", "-q", elsewhere], { timeout: 20_000 });
  const before = process.cwd();
  process.chdir(elsewhere);
  try {
    const w = world({
      views: [view([check("test", "CANCELLED", { job: 200 })]), view([check("test", "SUCCESS", { job: 201 })])],
      runs: [runs(wfRun({ conclusion: "cancelled" }))],
      jobs: { 200: ok({ steps: [], runner_name: null }) },
    });
    const r = await drive(w, "merge");
    assert.equal(r.exit, EXIT.READY);
    const [owner, name] = REPO.split("/");
    const names = (a) => a.includes(`owner=${owner}`) && a.includes(`name=${name}`);
    for (const a of r.argv) {
      const carries = a.some((x, i) => (x === "-R" && a[i + 1] === REPO) || String(x).startsWith(`repos/${REPO}/`)) || (a.includes("graphql") && names(a));
      assert.ok(carries, `no repository in: gh ${a.join(" ")}`);
    }
    const kinds = ["pr,view", "pr,merge", "run,rerun"].map((k) => r.argv.some((a) => a.slice(0, 2).join() === k));
    assert.deepEqual(kinds, [true, true, true]);
    for (const part of ["required_status_checks", "/rules/branches/", "/actions/runs?", "/actions/jobs/", "graphql"]) {
      assert.ok(r.argv.some((a) => a.some((x) => String(x).includes(part))), `a ${part} call was made`);
    }
  } finally {
    process.chdir(before);
  }
});

test("10. The rule line in pull-requests.md names a tool path that exists, and the scan finds it", () => {
  const text = fs.readFileSync(path.join(root, "common", "pull-requests.md"), "utf8").replace(/\s+/g, " ");
  const found = [...text.matchAll(/\.agents\/conventions\/(tools\/[\w./-]+\.mjs)/g)].map((m) => m[1]);
  assert.ok(found.includes("tools/pr-gate.mjs"), "the scan finds the known instance: the pr-gate line");
  for (const rel of found) assert.ok(fs.existsSync(path.join(root, rel)), `${rel} exists`);
});

test("Bad input fails with exit 8 and lists the legal values; no gh call is made", async () => {
  const cases = [
    [["wait", "--repo", REPO, "--pr", "7", "--frobnicate"], /--deadline-min/],
    [["cancel", "--repo", REPO, "--pr", "7"], /wait, merge/],
    [["merge", "--repo", REPO, "--pr", "7", "--method", "merge"], /squash, rebase/],
    [["wait", "--repo", "not-a-repo", "--pr", "7"], /owner\/name/],
    [["wait", "--repo", REPO, "--pr", "x"], /--pr/],
    [["wait", "--repo", REPO, "--pr", "7", "--deadline-min", "999"], /360/],
  ];
  for (const [argv, expected] of cases) {
    const w = world();
    const lines = [];
    const exit = await main(argv, { gh: w.gh, now: w.clock.now, sleep: w.clock.sleep, out: (l) => lines.push(l) });
    assert.equal(exit, EXIT.BAD_READ, argv.join(" "));
    assert.match(lines.join("\n"), expected);
    assert.equal(w.calls.length, 0);
  }
});

test("No source line passes the admin override or auto-merge to gh (the scan finds the sanctioned merge flag)", () => {
  const text = ["pr-gate.mjs", "lib/pr-gate-read.mjs"].map((f) => fs.readFileSync(path.join(here, f), "utf8")).join("\n");
  assert.ok(text.includes("--match-head-commit"), "the scan sees the one merge flag the tool does pass");
  assert.doesNotMatch(text, /--admin|--auto\b/);
});

test("parseJobRef reads the run and the job from a check's details URL, and refuses any other shape", () => {
  assert.deepEqual(parseJobRef(url(12, 34)), { run: "12", job: "34" });
  assert.deepEqual(parseJobRef(`${url(12, 34)}?pr=7`), { run: "12", job: "34" });
  for (const bad of [undefined, "", "https://example.invalid/x", `https://github.com/${REPO}/actions/runs/12`, `https://github.com/${REPO}/runs/34`]) {
    assert.equal(parseJobRef(bad), null, String(bad));
  }
});

test("decide is pure: frozen input is accepted, the old head's re-run memory is dropped, a re-run names its run", () => {
  const deep = (o) => { Object.values(o).forEach((v) => v && typeof v === "object" && deep(v)); return Object.freeze(o); };
  const snapshot = deep({ state: "OPEN", mergeable: "MERGEABLE", head: SHA_B, base: "main",
    rollup: [check("test", "CANCELLED", { job: 202 })], runs: [{ id: 100, workflowId: 1, name: "ci", event: "pull_request", runNumber: 1, attempt: 1, status: "completed", conclusion: "cancelled" }],
    jobs: { 202: { steps: 0, runner: "" } } });
  const stale = deep({ head: SHA_A, reran: { "100|test": "202" } });
  const d = decide(snapshot, ["test"], stale);
  assert.equal(d.exit, null);
  assert.deepEqual(d.rerun.map((r) => r.run), ["100"]);
  assert.equal(d.memory.head, SHA_B);
  assert.deepEqual(decide(snapshot, [], EMPTY_MEMORY).rerun.map((r) => r.run), ["100"]);
});
