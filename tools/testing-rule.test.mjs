#!/usr/bin/env node
/**
 * The freeze proves a body CHANGED. It cannot prove a body still SAYS what `common/test-runner-bounds.md` holds, and a
 * recorded replacement passes everything: an editor could shorten the section that bounds what a test file may start,
 * record the new hash, and leave a repository whose runner has a bound nobody can read any more. A hash is evidence
 * about review, never about meaning (`plan-change-rule.test.mjs` made the same argument for the plan-change rule).
 *
 * So the structure of the section is pinned, not its words: it states three numbered obligations, it makes no number
 * into law, it keeps its limits paragraph, and it names no address. Every case runs against the real file AND against
 * in-memory splices of it that must turn it red.
 *
 * PURE: strings in, strings out. Nothing here writes a file, makes a folder or spawns a process, so
 * `common/test-leftovers.md` asks nothing of this file.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

import { bodyOf, outsideFencedBlocks } from "./lib/rule-body.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = "common/test-runner-bounds.md";
const HEADING = "## A runner bounds what a test file may start, and a shim never resolves to itself";

function rule() {
  const file = path.join(root, SOURCE);
  assert.ok(fs.existsSync(file), `${SOURCE} does not exist`);
  return bodyOf(fs.readFileSync(file, "utf8"));
}

/** The section under `heading`, from the text OUTSIDE fences; the first assertion keeps a RED run honest. */
function section(body, heading) {
  const text = outsideFencedBlocks(body);
  const start = text.indexOf(`\n${heading}\n`);
  assert.notEqual(start, -1, `${SOURCE} has no section ${heading} — the section F27 writes`);
  const end = text.indexOf("\n## ", start + 1);
  return text.slice(start + 1, end === -1 ? undefined : end);
}

// ---- in-memory splices: each must change the text, or it proves nothing ----

function replaceOnce(body, find, replacement) {
  const first = body.indexOf(find);
  assert.notEqual(first, -1, `the splice found nothing to change: ${JSON.stringify(find)}`);
  assert.equal(body.indexOf(find, first + 1), -1, `the splice found ${JSON.stringify(find)} twice`);
  return body.slice(0, first) + replacement + body.slice(first + find.length);
}

/** Remove the text from `from` up to (not including) `to`; `to` null runs to the end. */
function cut(body, from, to) {
  const first = body.indexOf(from);
  assert.notEqual(first, -1, `the splice found nothing to cut: ${JSON.stringify(from)}`);
  const last = to === null ? body.length : body.indexOf(to, first);
  assert.notEqual(last, -1, `the splice found no end for the cut: ${JSON.stringify(to)}`);
  return body.slice(0, first) + body.slice(last);
}

// ---- the checks, as functions: the real body must pass them and a splice must not ----

const numberedItems = (body) => (section(body, HEADING).match(/^\d+\. \*\*/gm) ?? []).length;
function lawProblems(body) {
  const text = section(body, HEADING);
  const found = [];
  const digits = text.match(/\d{3,}/g);
  if (digits !== null) found.push(`a number of three digits or more: ${digits.join(", ")}`);
  if (/half\s+of\s+the\s+headroom/.test(text)) found.push("the headroom is a fraction of something");
  if (/\b(half|a third|a quarter)\b|\d+ ?%/.test(text)) found.push("a fraction as law");
  return found;
}
const hasParagraph = (body) => /^What this does not give/m.test(section(body, HEADING));
const ADDRESS = /\bdew_flow_|[\w./-]+\.(mjs|cjs|js|ts|cs|rs|sh|ps1|py|md)\b|\b[0-9a-f]{7,40}\b/;
const ADDRESS_CI = /\br9700/i;
// ---- cases ----

test("the section states the three obligations as three numbered bold items", () => {
  const body = rule();
  section(body, HEADING); // fails first, and for the right reason, while the section is missing
  assert.equal(numberedItems(body), 3, `${HEADING} must hold exactly three items of the form "N. **…**"`);
  const fourth = replaceOnce(body, "\nWhat this does not give", "\n4. **A fourth obligation.** Invented.\n\nWhat this does not give");
  assert.notEqual(numberedItems(fourth), 3, "a fourth item is still accepted");
  const two = cut(body, "2. **A shim", "3. **The repository");
  assert.notEqual(numberedItems(two), 3, "a missing second item is still accepted");
});

test("no number becomes law", () => {
  const body = rule();
  assert.deepEqual(lawProblems(body), [], `${HEADING} states a number as if it were the rule`);
  const withDefault = replaceOnce(body, "plus a headroom", "plus a headroom (default 3000)");
  assert.notDeepEqual(lawProblems(withDefault), [], "an inserted default of 3000 is still accepted");
  // the anchor stops before the section's line break (the new text wraps after "the"), so it holds for either wrapping
  const withHalf = replaceOnce(body, "it fires well below the", "it fires at half of the");
  assert.notDeepEqual(lawProblems(withHalf), [], "an inserted fraction of the headroom is still accepted");
  const withPercent = replaceOnce(body, "plus a headroom", "plus a headroom of 20 %");
  assert.notDeepEqual(lawProblems(withPercent), [], "an inserted percentage is still accepted");
  assert.doesNotMatch(section(body, HEADING), /half of the headroom/);
});

test("the section keeps its limits paragraph", () => {
  const body = rule();
  assert.ok(hasParagraph(body), `${HEADING} has no paragraph opening "What this does not give"`);
  const stripped = cut(body, "What this does not give", null);
  assert.equal(hasParagraph(stripped), false, "a section without its limits paragraph is still accepted");
});

test("the section names no address", () => {
  // `ownership-check.mjs` does not know every address (a consumer's short token, a file path, a sha): this is the guard.
  const body = rule();
  const text = section(body, HEADING);
  assert.doesNotMatch(text, ADDRESS, `${HEADING} names an address — a shared rule keeps the story and loses the address`);
  assert.doesNotMatch(text, ADDRESS_CI, `${HEADING} names the example repository by its token`);
  // each splice must be seen by one of the two patterns
  for (const inserted of ["(tests/run.mjs)", "(see test.sh)", "R9700", "0123456789abcdef0123456789abcdef01234567"]) {
    const spliced = section(replaceOnce(body, "plus a headroom", `plus a headroom ${inserted}`), HEADING);
    assert.ok(ADDRESS.test(spliced) || ADDRESS_CI.test(spliced), `an inserted ${inserted} is still accepted`);
  }
  // the positive control: the words the section is entitled to are not addresses
  for (const word of ["CAP_SYS_ADMIN", "RLIMIT_NPROC", "EAGAIN", "setsid", "PATH"]) {
    assert.doesNotMatch(word, ADDRESS, `${word} is read as an address`);
    assert.doesNotMatch(word, ADDRESS_CI, `${word} is read as an address`);
  }
});
