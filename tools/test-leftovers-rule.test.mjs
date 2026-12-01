#!/usr/bin/env node
/**
 * The five rule texts of the test-leftovers set — `common/test-leftovers.md` (the author rules every implement or test session
 * reads), `common/test-leftovers-detail.md` (the specification, selected by path), the baseline and exemptions companions
 * and the janitor rule: what each text is made of (core spans a private repository extracts, the `## Tokens` table the guards
 * read), that a read of one stays under the per-read cap, how they point at each other, how each is selected, and that no line
 * of any of them is a sweeper that cannot tell one user's leftovers from another's.
 *
 * The cap is proven on an INFLATED COPY in a scratch root, never by swapping the real file in place (the real file is
 * shared with every test running beside this one).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

import { gitWith } from "./lib/git.mjs";
import { ownedDir } from "./lib/owned.mjs";
import { run } from "./lib/rule-cli.mjs";
import { bodyOf } from "./lib/rule-body.mjs";
import { GUARD_MS } from "./lib/startup-ceilings.mjs";
import { broadLines } from "./lib/sweeper-scan.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const sourceRoot = path.resolve(here, "..");
const RULE = "common/test-leftovers.md";
const DETAIL = "common/test-leftovers-detail.md";
const COMPANION = "common/test-leftovers-janitor.md";
/** The `raw-temp` baseline's full definition (N1 of `todo/PLAN_raw_temp_baseline.md`): a companion, so the detail keeps headroom under the per-read cap. */
const BASELINE = "common/test-leftovers-baseline.md";
/** The `container-scoped` exemption (F41): provisions that extend §6 (b) and §7 of the detail, selected by the same paths as the detail. */
const EXEMPTIONS = "common/test-leftovers-exemptions.md";
const CAP = 32768;
const BEGIN = "<!-- core:begin -->\n";
const END = "<!-- core:end -->";
const gitGuarded = gitWith({ timeoutMs: GUARD_MS });

const read = (file) => fs.readFileSync(path.join(sourceRoot, file), "utf8").replaceAll("\r\n", "\n");

/** The text between each `<!-- core:begin -->\n` and the next `<!-- core:end -->` — the definition the private sibling extracts with. */
function spansOf(text) {
  const spans = [];
  for (let from = 0; ;) {
    const begin = text.indexOf(BEGIN, from);
    if (begin < 0) return spans;
    const end = text.indexOf(END, begin + BEGIN.length);
    assert.ok(end > begin, "a core span opened and never closed");
    spans.push(text.slice(begin + BEGIN.length, end));
    from = end + END.length;
  }
}

test("S1 1 the core has one core span, the detail two and the companion one, each non-empty", () => {
  const rule = spansOf(read(RULE));
  const detail = spansOf(read(DETAIL));
  assert.equal(rule.length, 1, "common/test-leftovers.md carries one span");
  assert.equal(detail.length, 2, "common/test-leftovers-detail.md carries two spans, the `## Tokens` table between them");
  assert.equal(spansOf(read(COMPANION)).length, 1, "the companion carries one span");
  assert.equal(spansOf(read(BASELINE)).length, 1, "the baseline companion carries one span");
  for (const span of [...rule, ...detail, ...spansOf(read(COMPANION)), ...spansOf(read(BASELINE))]) assert.ok(span.trim().length > 1000, "a span is the text, not a marker");
});

test("S1 2 a read of the detail refuses above the cap, proven on an inflated copy in a scratch root", (t) => {
  for (const file of [RULE, DETAIL, COMPANION, BASELINE, EXEMPTIONS]) assert.ok(Buffer.byteLength(bodyOf(read(file))) <= CAP, `${file}: the real body is under the per-read cap`);
  const root = ownedDir(t, "rule cap copy");
  for (const name of ["common", "csharp", "rust", "typescript", "AGENTS.md", "CLAUDE.md", "ENTRY.md", ".agents", "README.md", "research"]) {
    fs.cpSync(path.join(sourceRoot, name), path.join(root, name), { recursive: true });
  }
  gitGuarded(root, "init", "-q");
  gitGuarded(root, "-c", "user.name=Rule test", "-c", "user.email=rules@example.invalid", "-c", "commit.gpgsign=false", "commit", "--allow-empty", "-qm", "fixture");
  const invoke = (args) => run([...args, "--repo", root], root);
  const readDetail = ["read", "--task", "implement", "--file", DETAIL, "--only", "common.test-leftovers-detail"]; // the detail is selected by its path
  assert.match(invoke(readDetail), /END RULE common\.test-leftovers-detail/, "the unchanged copy reads");
  const filler = "A line that only makes the rule longer.\n";
  fs.appendFileSync(path.join(root, DETAIL), `\n${filler.repeat(Math.ceil((CAP - Buffer.byteLength(bodyOf(read(DETAIL)))) / Buffer.byteLength(filler)) + 2)}`); // past the cap, whatever the body weighs now
  assert.throws(() => invoke(readDetail), /exceeds 32 KiB per read/);
});

test("S1 3 no line of any of the five files is an owner-blind sweep pattern", () => {
  for (const file of [RULE, DETAIL, COMPANION, BASELINE, EXEMPTIONS]) assert.deepEqual(broadLines(read(file)), [], `${file} holds a sweep that names no owner`);
});

test("S1 4 the core names the detail and the janitor rule; the detail and the janitor rule name the core; every section the core cites is a heading of the detail", () => {
  const rule = spansOf(read(RULE)).join("\n");
  const detail = bodyOf(read(DETAIL));
  const companion = spansOf(read(COMPANION)).join("\n");
  assert.ok(rule.includes("`" + DETAIL + "`"), "the core points at the detail by path");
  assert.ok(rule.includes("`" + COMPANION + "`"), "the core points at the janitor rule by path");
  assert.ok(detail.includes("`" + RULE + "`"), "the detail's header points back at the core");
  assert.ok(companion.includes("`" + RULE + "`"), "the janitor rule points back at the core");
  assert.doesNotMatch(rule + spansOf(read(DETAIL)).join("\n") + companion, /\]\([^)]+\)/, "no markdown link inside a span");
  const headings = detail.split("\n").filter((line) => line.startsWith("## "));
  const cited = [...rule.matchAll(/§(\d+)/g)].map((match) => match[1]);
  assert.ok(cited.length > 0, "the core cites sections of the detail");
  for (const number of cited) assert.ok(headings.some((heading) => heading.startsWith(`## ${number}. `)), `§${number} of the core's text is a heading of the detail`);
  const baseline = read(BASELINE);
  const exemptions = read(EXEMPTIONS);
  const section7 = detail.slice(detail.indexOf("## 7. "), detail.indexOf("## The janitor"));
  assert.ok(section7.includes("`" + BASELINE + "`"), "§7 of the detail names the baseline file by path");
  assert.ok(baseline.includes("`" + DETAIL + "`"), "the baseline names the detail by path");
  assert.ok(exemptions.includes("`" + DETAIL + "`"), "the exemptions file names the detail by path");
  assert.ok(Buffer.byteLength(bodyOf(read(DETAIL))) <= CAP - 800, "the detail keeps at least 800 B of headroom under the per-read cap");
});

test("S1 11 the companion is selected for `implement` on the baseline file: a coder who writes one is handed its definition [E2-a]", () => {
  const listed = (task, file) => JSON.parse(run(["explain", "--task", task, "--file", file, "--repo", sourceRoot], sourceRoot)).rules.map((rule) => rule.id);
  for (const task of ["implement", "test", "audit", "policy", "release", "pr"]) {
    assert.ok(listed(task, "raw-temp-baseline.json").includes("common.test-leftovers-baseline"), `${task}: the companion is selected`);
  }
});

test("F41 the exemptions companion is selected on a test file by its paths, is under the per-read cap, and is the one place the `container-scoped` provisions are written", () => {
  const listed = (task, file) => JSON.parse(run(["explain", "--task", task, "--file", file, "--repo", sourceRoot], sourceRoot)).rules.map((rule) => rule.id);
  for (const task of ["implement", "test", "audit", "policy", "release", "pr"]) {
    const ids = listed(task, "tools/leftovers-check.test.mjs");
    assert.ok(ids.includes("common.test-leftovers-detail"), `${task}: the detail is selected`);
    assert.ok(ids.includes("common.test-leftovers-exemptions"), `${task}: the companion is selected`);
  }
  assert.ok(Buffer.byteLength(bodyOf(read(EXEMPTIONS))) <= CAP - 800, "the companion keeps headroom under the per-read cap");
  assert.ok(spansOf(read(EXEMPTIONS)).join("\n").includes("container-scoped"), "the companion decides about `container-scoped`");
});

test("S1 5 every example name carries an owner of the grammar; the old form appears only as the legacy name's own description", () => {
  const text = [...spansOf(read(RULE)), ...spansOf(read(DETAIL)), ...spansOf(read(COMPANION)), ...spansOf(read(BASELINE)), ...spansOf(read(EXEMPTIONS))].join("\n");
  const found = [...text.matchAll(/(teststodelete)[-_](<[a-z]+>|[A-Za-z0-9]+)/gi)].filter((match) => match[1] !== "TESTSTODELETE"); // the upper-case spelling is an environment variable, not a name
  assert.ok(found.length > 5, "the texts do carry examples");
  for (const { 2: segment, index } of found) {
    const legacySentence = segment === "<repo>" && text.slice(Math.max(0, index - 400), index).includes("legacy name");
    assert.ok(legacySentence || /^(?:<owner>|[uw][0-9]{1,10}|exempt|quarantine|baseline)$/.test(segment), "`" + segment + "` follows the prefix and is no owner");
  }
  assert.equal(found.filter((match) => match[2] === "<repo>").length, 1, "the old form is spelled once, where the legacy name is defined");
});

test("S1 6 each file of the set has its own frontmatter: the core by task, the detail, the baseline and the exemptions by the same paths and tasks, the janitor rule by its paths and the audit and release tasks", () => {
  const head = (file) => read(file).split("\n---\n")[0];
  const PATHS = '["**/{O,o}wned*","**/*{L,l}eftovers*","**/{L,l}eftovers/**","**/*{S,s}weep*","**/janitor*","raw-temp-baseline.json","**/*Fixture*.cs","**/{docker-,}compose*.{yml,yaml}","**/{globalSetup,conftest}.*",".github/workflows/**","common/test-leftovers*.md","tools/lib/owned*.mjs"]';
  const TASKS = '["implement","test","audit","release","policy","pr"]';
  const gated = (id) => `---\nid: "${id}"\nload: "conditional"\npaths: ${PATHS}\npath_tasks: ${TASKS}`;
  assert.equal(head(RULE), '---\nid: "common.test-leftovers"\nload: "conditional"\ntasks: ["implement","test","audit"]', "the core has no depends: the detail is read by its paths");
  assert.equal(head(DETAIL), gated("common.test-leftovers-detail"));
  assert.equal(head(BASELINE), gated("common.test-leftovers-baseline"));
  assert.equal(head(EXEMPTIONS), gated("common.test-leftovers-exemptions"));
  assert.equal(head(COMPANION), '---\nid: "common.test-leftovers-janitor"\nload: "conditional"\ntasks: ["audit","release"]\npaths: ["tools/janitor.sh","**/janitor*"]');
});
