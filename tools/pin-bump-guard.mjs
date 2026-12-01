#!/usr/bin/env node
// pin-bump-guard.mjs — may this pull request auto-merge? Only a Dependabot bump of the conventions pin that
// moves it forward to the current `release` tip may.
//
// Dependabot's `gitsubmodule` ecosystem opens the bump PR; the consumer's autobump workflow runs this guard
// and turns on auto-merge only when it exits 0. Auto-merge then waits for the consumer's required checks, so a
// red CI never merges (branch protection decides that, not this file).
//
// The guard never touches the network. The workflow passes the facts in, so a test can pass any of them:
//   --author <login>            the PR author (github.event.pull_request.user.login)
//   --base <sha> --head <sha>   commits of the consumer repository checked out at the working directory
//   --old <sha>                 the gitlink at the CURRENT tip of the base branch (default: the gitlink at --base);
//                               the compare status must be computed from it: old...new
//   --path <path>               the mount; default .agents/conventions
//   --release-tip <sha>         the conventions repository's `release` tip (git ls-remote)
//   --compare-status <status>   `gh api repos/<conventions>/compare/<old>...<new> --jq .status`:
//                               ahead | behind | diverged | identical
//
// Conditions, all of which must hold (every failed one is named):
//   a. the author is exactly `dependabot[bot]`;
//   b. the diff base..head touches exactly the one path;
//   c. that path is a gitlink (mode 160000) in both trees;
//   d. the new gitlink sha equals the release tip;
//   e. the compare status is `ahead` — a forward move from the pin the base branch holds now, never a rewind or a
//      side branch (a bump older than the base's current pin is `behind`).
//
// Exit: 0 OK, 1 a condition failed or an input is missing/invalid.

import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";

import { execFileSync } from "node:child_process";

// No import from ./lib: the workflow downloads this ONE file from the release tip and runs it alone, so it
// must stand by itself. Arguments are an array, never shell syntax.
const gitIn = (repo, ...args) =>
  execFileSync("git", ["-C", repo, ...args], { encoding: "utf8", timeout: 30000, maxBuffer: 4 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] }).trimEnd();

export const BOT = "dependabot[bot]";
const SHA = /^[0-9a-f]{40}$/;

/** The gitlink sha at `path` in `commit`, or null when the path is absent or is not mode 160000. */
function gitlinkAt(git, commit, path) {
  let listing;
  try {
    listing = git(".", "ls-tree", commit, "--", path);
  } catch {
    return { sha: null, why: `cannot read ${commit}` };
  }
  const entry = /^(\d+) (\w+) ([0-9a-f]+)\t/.exec(listing);
  if (entry === null) return { sha: null, why: `nothing is committed at ${path} in ${commit.slice(0, 12)}` };
  if (entry[1] !== "160000") return { sha: null, why: `${path} is a ${entry[2]} (mode ${entry[1]}) in ${commit.slice(0, 12)}, not a gitlink (160000)` };
  return { sha: entry[3], why: "" };
}

/** Pure decision: returns the list of failed conditions (empty means the PR may auto-merge). */
export function judge({ author, base, head, path, releaseTip, compareStatus, old }, git = gitIn) {
  const failed = [];

  if (author !== BOT) failed.push(`(a) author is ${JSON.stringify(author ?? "")}, not exactly ${BOT}`);

  let changed = [];
  try {
    changed = git(".", "diff", "--name-only", base, head).split("\n").filter(Boolean);
  } catch (error) {
    failed.push(`(b) cannot diff ${base}..${head}: ${error.message.split("\n")[0]}`);
  }
  if (changed.length > 0 && !(changed.length === 1 && changed[0] === path)) {
    failed.push(`(b) the diff touches ${changed.join(", ")}; it must touch only ${path}`);
  } else if (changed.length === 0 && !failed.some(f => f.startsWith("(b)"))) {
    failed.push(`(b) the diff is empty; it must change exactly ${path}`);
  }

  const before = gitlinkAt(git, base, path);
  const after = gitlinkAt(git, head, path);
  if (before.sha === null) failed.push(`(c) ${before.why}`);
  if (after.sha === null) failed.push(`(c) ${after.why}`);

  if (after.sha !== null && after.sha !== releaseTip) {
    failed.push(`(d) the new pin ${after.sha} is not the release tip ${releaseTip}`);
  }
  if (old !== undefined && after.sha !== null && after.sha === old) {
    failed.push(`(e) the base branch already holds ${old}; there is nothing to bump`);
  }
  if (compareStatus !== "ahead") {
    failed.push(`(e) the compare status is ${JSON.stringify(compareStatus ?? "")}; a pin may only move ahead`);
  }
  return { failed, from: old ?? before.sha, to: after.sha };
}

function main(argv) {
  let values;
  try {
    ({ values } = parseArgs({
      args: argv,
      options: {
        author: { type: "string" },
        base: { type: "string" },
        head: { type: "string" },
        old: { type: "string" },
        path: { type: "string", default: ".agents/conventions" },
        "release-tip": { type: "string" },
        "compare-status": { type: "string" },
      },
      strict: true,
    }));
  } catch (error) {
    console.error(`pin-bump-guard: ${error.message}`);
    return 1;
  }

  const missing = ["author", "base", "head", "release-tip", "compare-status"].filter(k => !values[k]);
  if (missing.length > 0) {
    const flags = missing.map(k => "--" + k).join(", ");
    console.error(`pin-bump-guard: NOT OK — missing ${flags}; the workflow must pass every fact.`);
    return 1;
  }
  const bad = ["base", "head", "release-tip", "old"].filter(k => values[k] !== undefined && !SHA.test(values[k]));
  if (bad.length > 0) {
    const flags = bad.map(k => "--" + k).join(", ");
    console.error(`pin-bump-guard: NOT OK — ${flags} must be a 40-character lowercase sha.`);
    return 1;
  }
  // The mount path reaches git only after `--`, and must be a plain relative path: no option, no `..`, no absolute path.
  if (!/^[A-Za-z0-9_.][A-Za-z0-9_./-]*$/.test(values.path) || values.path.split("/").includes("..")) {
    console.error("pin-bump-guard: NOT OK — --path must be a plain relative path inside the repository.");
    return 1;
  }

  const { failed, from, to } = judge({
    author: values.author,
    base: values.base,
    head: values.head,
    path: values.path,
    releaseTip: values["release-tip"],
    compareStatus: values["compare-status"],
    old: values.old,
  });
  if (failed.length > 0) {
    console.error("pin-bump-guard: NOT OK — this PR must not auto-merge:");
    for (const f of failed) console.error(`  ${f}`);
    return 1;
  }
  console.log(`pin-bump-guard: OK — ${values.author} moved ${values.path} ${from.slice(0, 12)} → ${to.slice(0, 12)}, the release tip, forward, and touched nothing else.`);
  return 0;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(main(process.argv.slice(2)));
}
