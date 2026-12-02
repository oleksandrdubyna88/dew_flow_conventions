#!/usr/bin/env node
/**
 * `pin-bump-guard.mjs`'s tests: may this pull request auto-merge? Each case builds a real consumer repository in a
 * temp folder (a gitlink through `update-index --cacheinfo`, as `pin-check.test.mjs` does — the guard reads tree
 * entries, never the submodule's contents) and runs the real tool with the facts the workflow would pass in.
 * Nothing here touches the network.
 *
 * Also here: the consumer templates parse (the autobump stub is tested in `conventions-autobump.test.mjs`).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

import { ownedDir } from "./lib/owned.mjs";
import { GUARD_MS } from "./lib/startup-ceilings.mjs";
import { gitWith } from "./lib/git.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const tool = path.join(here, "pin-bump-guard.mjs");
const git = gitWith({ timeoutMs: GUARD_MS });

const MOUNT = ".agents/conventions";
const OLD = "a".repeat(40);
const NEW = "b".repeat(40);

function commit(repo, message) {
  git(repo, "-c", "user.name=Guard test", "-c", "user.email=guard@example.invalid", "-c", "commit.gpgsign=false", "commit", "-q", "-m", message);
  return git(repo, "rev-parse", "HEAD");
}

/** A consumer at `base` (the mount pinned at OLD), and a `head` made by `change(repo)`. Returns both shas. */
function bump(t, change) {
  const repo = ownedDir(t, "pin-bump-guard");
  git(repo, "init", "-q", "--initial-branch=main", repo);
  fs.writeFileSync(path.join(repo, "README.md"), "consumer\n");
  git(repo, "add", "README.md");
  git(repo, "update-index", "--add", "--cacheinfo", `160000,${OLD},${MOUNT}`);
  const base = commit(repo, "pinned");
  change(repo);
  const head = commit(repo, "bump");
  return { repo, base, head };
}

const forward = repo => git(repo, "update-index", "--cacheinfo", `160000,${NEW},${MOUNT}`);

function run({ repo, base, head }, overrides = {}) {
  const facts = { author: "dependabot[bot]", base, head, "release-tip": NEW, "compare-status": "ahead", ...overrides };
  const args = Object.entries(facts).flatMap(([k, v]) => (v === undefined ? [] : [`--${k}`, v]));
  const result = spawnSync(process.execPath, [tool, ...args], { cwd: repo, encoding: "utf8", timeout: GUARD_MS });
  return { code: result.status, out: `${result.stdout}${result.stderr}` };
}

test("a pin-only forward bump by the bot to the release tip may merge", t => {
  const pr = bump(t, forward);
  const { code, out } = run(pr);
  assert.equal(code, 0, out);
  assert.match(out, /^pin-bump-guard: OK — dependabot\[bot\] moved \.agents\/conventions aaaaaaaaaaaa → bbbbbbbbbbbb/);
});

test("a mixed diff — the gitlink and another file — must not merge", t => {
  const pr = bump(t, repo => {
    forward(repo);
    fs.writeFileSync(path.join(repo, "README.md"), "changed\n");
    git(repo, "add", "README.md");
  });
  const { code, out } = run(pr);
  assert.equal(code, 1, out);
  assert.match(out, /\(b\) the diff touches .*README\.md/);
});

test("an author that is not dependabot[bot] must not merge, even for a perfect bump", t => {
  const pr = bump(t, forward);
  for (const author of ["octocat", "dependabot", "dependabot[bot]-fake", "Dependabot[bot]"]) {
    const { code, out } = run(pr, { author });
    assert.equal(code, 1, `${author}: ${out}`);
    assert.match(out, /\(a\) author is/);
  }
});

test("a new pin that is not the release tip must not merge", t => {
  const pr = bump(t, forward);
  const { code, out } = run(pr, { "release-tip": "c".repeat(40) });
  assert.equal(code, 1, out);
  assert.match(out, /\(d\) the new pin b+ is not the release tip c+/);
});

test("a backward or diverged move must not merge", t => {
  const pr = bump(t, forward);
  for (const status of ["behind", "diverged", "identical", "bogus"]) {
    const { code, out } = run(pr, { "compare-status": status });
    assert.equal(code, 1, `${status}: ${out}`);
    assert.match(out, /\(e\) the compare status is/);
  }
});

test("a bump older than the pin the base branch holds NOW is backward, even though its merge base is older still", t => {
  // The PR moves a -> b. Meanwhile the base branch moved on to c, which is NEWER than b. The merge-base pin (a) says
  // "forward"; the current base pin (c) says the PR would move the pin back. The workflow computes the compare
  // status from the current base (c...b = behind) and passes --old c.
  const pr = bump(t, forward);
  const current = "c".repeat(40);
  const { code, out } = run(pr, { old: current, "compare-status": "behind" });
  assert.equal(code, 1, out);
  assert.match(out, /\(e\) the compare status is "behind"/);
});

test("--old: a forward bump from the pin the base holds now may merge, and the message names that pin", t => {
  const pr = bump(t, forward);
  const { code, out } = run(pr, { old: "c".repeat(40), "compare-status": "ahead" });
  assert.equal(code, 0, out);
  assert.match(out, /moved \.agents\/conventions cccccccccccc → bbbbbbbbbbbb/);
});

test("--old equal to the new pin means the base already has it, and must not merge", t => {
  const pr = bump(t, forward);
  const { code, out } = run(pr, { old: NEW, "compare-status": "ahead" });
  assert.equal(code, 1, out);
  assert.match(out, /already holds/);
});

test("a malformed --old is a refusal", t => {
  const pr = bump(t, forward);
  const { code, out } = run(pr, { old: "main" });
  assert.equal(code, 1, out);
  assert.match(out, /--old must be a 40-character/);
});

test("a path that is not a gitlink must not merge", t => {
  // The mount replaced by vendored files: a directory in both trees.
  const repo = ownedDir(t, "pin-bump-guard");
  git(repo, "init", "-q", "--initial-branch=main", repo);
  fs.mkdirSync(path.join(repo, MOUNT), { recursive: true });
  fs.writeFileSync(path.join(repo, MOUNT, "a.txt"), "one\n");
  git(repo, "add", MOUNT);
  const base = commit(repo, "vendored");
  fs.writeFileSync(path.join(repo, MOUNT, "a.txt"), "two\n");
  git(repo, "add", MOUNT);
  const head = commit(repo, "edit");
  const { code, out } = run({ repo, base, head });
  assert.equal(code, 1, out);
  assert.match(out, /\(b\) the diff touches/);
  assert.match(out, /\(c\) .* is a tree \(mode 040000\)/);
});

test("a gitlink that becomes a file is not a gitlink in the new tree", t => {
  const pr = bump(t, repo => {
    git(repo, "rm", "-q", "--cached", MOUNT);
    fs.mkdirSync(path.join(repo, ".agents"), { recursive: true });
    fs.writeFileSync(path.join(repo, MOUNT), "now a file\n");
    git(repo, "add", MOUNT);
  });
  const { code, out } = run(pr);
  assert.equal(code, 1, out);
  assert.match(out, /\(c\) .*not a gitlink \(160000\)/);
});

test("every failed condition is named, not only the first", t => {
  const pr = bump(t, repo => {
    forward(repo);
    fs.writeFileSync(path.join(repo, "README.md"), "changed\n");
    git(repo, "add", "README.md");
  });
  const { code, out } = run(pr, { author: "octocat", "release-tip": "c".repeat(40), "compare-status": "behind" });
  assert.equal(code, 1, out);
  for (const letter of ["a", "b", "d", "e"]) assert.match(out, new RegExp(`\\(${letter}\\)`));
});

test("a missing or malformed fact is a refusal, never a pass", t => {
  const pr = bump(t, forward);
  for (const missing of ["author", "release-tip", "compare-status"]) {
    const { code, out } = run(pr, { [missing]: undefined });
    assert.equal(code, 1, `${missing}: ${out}`);
    assert.match(out, new RegExp(`missing --${missing}`));
  }
  const bad = run(pr, { "release-tip": "main" });
  assert.equal(bad.code, 1, bad.out);
  assert.match(bad.out, /40-character/);
  const unknown = spawnSync(process.execPath, [tool, "--nope"], { cwd: pr.repo, encoding: "utf8", timeout: GUARD_MS });
  assert.equal(unknown.status, 1);
});

test("the guard runs as one downloaded file, away from tools/lib", t => {
  // The workflow saves it to $RUNNER_TEMP and runs it there: an import of ./lib would fail at the runner.
  const pr = bump(t, forward);
  const lone = ownedDir(t, "pin-bump-guard-lone");
  const copy = path.join(lone, "guard.mjs");
  fs.copyFileSync(tool, copy);
  const result = spawnSync(process.execPath, [copy, "--author", "dependabot[bot]", "--base", pr.base, "--head", pr.head,
    "--release-tip", NEW, "--compare-status", "ahead"], { cwd: pr.repo, encoding: "utf8", timeout: GUARD_MS });
  assert.equal(result.status, 0, `${result.stdout}${result.stderr}`);
});

// ---------- the consumer templates ----------

const template = name => fs.readFileSync(path.join(here, "templates", name), "utf8");

test("the dependabot entry follows the conventions mount only, with the rule prefix and no cooldown", () => {
  const doc = parse(template("conventions-dependabot.yml"));
  const [entry] = doc.updates;
  assert.equal(entry["package-ecosystem"], "gitsubmodule");
  assert.equal(entry.directory, "/");
  assert.equal(entry.schedule.interval, "daily");
  assert.deepEqual(entry.allow, [{ "dependency-name": ".agents/conventions" }]);
  assert.equal(entry["commit-message"].prefix, "chore(rules)");
  assert.deepEqual(entry.cooldown.exclude, [".agents/conventions"], "the mount skips Dependabot's default cooldown");
});

test("the scheduled workflow runs pin-check strictly, weekly and on demand", () => {
  const doc = parse(template("conventions-pin-schedule.yml"));
  assert.ok(doc.on.schedule[0].cron);
  assert.ok("workflow_dispatch" in doc.on);
  const checkout = doc.jobs["pin-check"].steps.find(s => s.uses?.startsWith("actions/checkout"));
  assert.equal(checkout.with.submodules, true);
  const runs = doc.jobs["pin-check"].steps.map(s => s.run ?? "");
  assert.ok(runs.includes("node .agents/conventions/tools/pin-check.mjs"));
  assert.ok(!runs.some(r => r.includes("--warn")));
});

test("a --path that is not a plain relative path is refused before git sees it", () => {
  for (const bad of ["-c", "../x", "/abs", "a/../b"]) {
    const r = spawnSync(process.execPath, [tool, "--author", "dependabot[bot]", "--base", "a".repeat(40), "--head", "b".repeat(40),
      "--release-tip", "c".repeat(40), "--compare-status", "ahead", `--path=${bad}`], { encoding: "utf8" });
    assert.equal(r.status, 1, bad);
    assert.match(r.stderr, /--path must be a plain relative path/, bad);
  }
});
