#!/usr/bin/env node
/**
 * The autobump decision is a reusable workflow in this repository; consumers keep a stub that calls it at
 * `@release`. These tests read both YAML files: the reusable one runs only on `workflow_call` and ignores every PR
 * that is not a conventions bump (without touching auto-merge); the stub is what a consumer copies once.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (...p) => fs.readFileSync(path.join(here, ...p), "utf8");
const reusableText = read("..", ".github", "workflows", "conventions-autobump.yml");
const stubText = read("templates", "conventions-autobump.yml");
const reusable = parse(reusableText);
const stub = parse(stubText);

const steps = reusable.jobs.decide.steps;
const gate = steps.find(s => s.id === "gate");
const decide = steps.find(s => s.name === "Decide and enable auto-merge");

test("the reusable workflow runs only on workflow_call and takes the mount as an input", () => {
  assert.deepEqual(Object.keys(reusable.on), ["workflow_call"]);
  assert.equal(reusable.on.workflow_call.inputs.mount.default, ".agents/conventions");
  assert.equal(reusable.jobs.decide.env.MOUNT, "${{ inputs.mount }}");
  assert.equal(reusable.jobs.decide.env.GH_TOKEN, "${{ github.token }}");
  assert.equal(reusable.jobs.decide.env.AUTHOR, "${{ github.event.pull_request.user.login }}");
  assert.deepEqual(reusable.permissions, { contents: "write", "pull-requests": "write" });
});

test("the gate needs the author, a dependabot/submodules/ head ref and the mount in the PR's own diff", () => {
  assert.ok(gate, "a step with id gate");
  const meta = steps[0];
  assert.equal(meta.id, "meta", "the first step classifies from the event alone, before any checkout");
  assert.match(meta.run, /\[ "\$AUTHOR" = "dependabot\[bot\]" \]/);
  assert.match(meta.run, /dependabot\/submodules\//);
  assert.doesNotMatch(meta.run, /git |gh /, "no command that can fail");
  for (const s of steps.slice(1, steps.indexOf(gate) + 1)) assert.equal(s.if, "steps.meta.outputs.candidate == 'true'", "checkout and gate only for a candidate");
  assert.ok(steps.indexOf(gate) <= 2, "the gate comes before everything that can touch auto-merge");
  assert.ok(!steps.slice(0, steps.indexOf(gate)).some(s => /gh pr merge/.test(s.run ?? "")));
  assert.match(gate.run, /\[ "\$AUTHOR" = "dependabot\[bot\]" \]/);
  assert.match(gate.run, /\[\[ "\$HEAD_REF" == dependabot\/submodules\/\* \]\]/);
  assert.match(gate.run, /git merge-base "\$BASE_SHA" "\$HEAD_SHA"/);
  assert.match(gate.run, /git diff --name-only "\$BASE" "\$HEAD_SHA"/);
  assert.match(gate.run, /grep -qxF -- "\$MOUNT"/);
  assert.equal(reusable.jobs.decide.env.HEAD_REF, "${{ github.event.pull_request.head.ref }}");
});

test("a non-candidate runs no gh command; a candidate that is not a bump loses auto-merge and exits 0", () => {
  const meta = steps[0];
  assert.doesNotMatch(meta.run, /gh /, "a PR that is not Dependabot's submodule update never reaches gh");
  const disable = gate.run.indexOf('gh pr merge --disable-auto "$PR_URL" || true');
  const check = gate.run.indexOf("bump=false");
  const notBump = gate.run.indexOf("not a conventions bump — nothing to decide");
  const exit0 = gate.run.indexOf("exit 0", notBump);
  assert.ok(disable >= 0 && disable < check, "a candidate loses any earlier yes FIRST, before the bump check");
  assert.ok(notBump > 0 && exit0 > notBump, "says so and exits 0");
  assert.doesNotMatch(gate.run, /gh pr merge --auto/, "the gate never turns auto-merge on");
});

test("every later step waits for the gate; one decision per PR at a time", () => {
  const after = steps.slice(steps.indexOf(gate) + 1);
  assert.ok(after.length >= 2);
  assert.ok(after.every(s => s.if === "steps.gate.outputs.bump == 'true'"), "later steps wait for the gate");
  const checkout = steps.find(s => s.uses?.startsWith("actions/checkout"));
  assert.equal(checkout.with["fetch-depth"], 0);
  assert.equal(checkout.with.submodules, false);
  assert.ok(steps.indexOf(checkout) < steps.indexOf(gate));
  for (const s of steps.filter(s => s.uses)) assert.match(s.uses, /@[0-9a-f]{40}$/, `${s.uses} is pinned to a sha`);
  const c = reusable.jobs.decide.concurrency;
  assert.match(c.group, /github\.event\.pull_request\.number/, "grouped per PR");
  assert.equal(c["cancel-in-progress"], true, "a newer push cancels an older run");
});

test("the decision gathers facts strictly, takes the guard from the release tip, merges only after it and only this head", () => {
  const script = decide.run;
  assert.match(script, /^set -euo pipefail/);
  assert.match(script, /git fetch -q origin "\$BASE_REF"/);
  assert.match(script, /OLD=\$\(git rev-parse "origin\/\$BASE_REF:\$MOUNT"\)/, "the pin the base holds NOW");
  assert.match(script, /--old "\$OLD"/);
  assert.match(script, /raw\.githubusercontent\.com\/\$CONVENTIONS\/\$TIP\/tools\/pin-bump-guard\.mjs/);
  assert.doesNotMatch(script, /githubusercontent\.com\/[^\n]*\$NEW\//, "never from the PR's own gitlink");
  assert.match(script, /ls-remote .*refs\/heads\/release/);
  assert.match(script, /compare\/\$OLD\.\.\.\$NEW/);
  const guard = script.indexOf('node "$RUNNER_TEMP/guard.mjs"');
  const merge = script.indexOf('gh pr merge --auto --squash --match-head-commit "$HEAD_SHA" "$PR_URL"');
  const no = script.indexOf("exit 1", merge);
  assert.ok(guard > 0 && merge > guard, "merge only after the guard, bound to the checked head");
  assert.ok(no > merge && script.slice(merge, no).includes("else"), "a guard no ends in exit 1");
  assert.equal(script.match(/gh pr merge --auto/g).length, 1, "one enabling merge command, behind the guard");
});

test("the consumer stub calls the reusable workflow at @release and grants the two permissions", () => {
  assert.deepEqual(stub.on.pull_request.types, ["opened", "synchronize", "reopened", "edited"]);
  assert.deepEqual(stub.permissions, { contents: "write", "pull-requests": "write" });
  const job = stub.jobs.autobump;
  assert.equal(job.uses, "oleksandrdubyna88/dew_flow_conventions/.github/workflows/conventions-autobump.yml@release");
  assert.equal(job.if, undefined, "a job-level if would make the required check missing on a person's PR");
  assert.equal(job.steps, undefined, "the stub holds no logic");
  assert.ok(stubText.includes("autobump / decide"), "the header names the check to require");
});
