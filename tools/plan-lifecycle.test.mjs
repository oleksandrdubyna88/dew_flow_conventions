#!/usr/bin/env node
/**
 * `plan-lifecycle.mjs`'s own tests: a parent plan and its epic document (`PLAN_<topic>_E1.md`) sit side by
 * side in `todo/`, and the folder's index must name BOTH. The epic document is the one a hurried edit
 * forgets, because the parent already has its row.
 *
 * The second half proves that a plan stopped for a re-review is not reported as finished. The change-ledger check
 * retired 2026-12-01 (research/PLAN_conventions_cleanup.md P5); the stop phrase stays for `isFullyDone`.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { ownedDir } from "./lib/owned.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const script = path.resolve(here, "plan-lifecycle.mjs");

function repo(t, readmeRows) {
  const root = ownedDir(t, "plan-lifecycle ");
  const put = (name, text) => {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    fs.writeFileSync(path.join(root, name), text);
  };
  const plan = title => `# PLAN — ${title}\n\n> Status: **in progress, 2026-10-13.** Work is still open.\n\nBody.\n`;
  put("todo/PLAN_x.md", plan("parent"));
  put("todo/PLAN_x_E1.md", plan("epic one"));
  put("todo/README.md", `# todo\n\n## Currently open\n\n| Plan | What |\n|---|---|\n${readmeRows}\n`);
  put("research/README.md", "# research\n");
  return root;
}

const lifecycle = root => spawnSync(process.execPath, [script, root], { encoding: "utf8", timeout: 10000 });
const row = name => `| [${name}](${name}) | open |`;

test("a parent plan and its epic document are clean only when the todo index lists both", t => {
  const clean = lifecycle(repo(t, [row("PLAN_x.md"), row("PLAN_x_E1.md")].join("\n")));
  assert.equal(clean.status, 0, clean.stderr);
  assert.match(clean.stdout, /clean/);

  const missing = lifecycle(repo(t, row("PLAN_x.md")));
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /todo\/README\.md omits PLAN_x_E1\.md/);
  assert.doesNotMatch(missing.stderr, /omits PLAN_x\.md/);
});

// ---- a stopped plan is not a finished plan ----

const IN_PROGRESS = "> Status: **in progress, 2026-10-28.** Work is open.";
const STOPPED = "> Status: **stopped for re-review, 2026-10-28.** Two changes after approval.";

const plan = (status) => ["# PLAN — x", "", status, "", "## Goal", "", "Body.", ""].join("\n");

/** A folder of plans with an index that lists every one of them, so no `index` finding hides the one under test. */
function estate(t, files) {
  const root = ownedDir(t, "plan-lifecycle ");
  const put = (name, text) => {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    fs.writeFileSync(path.join(root, name), text);
  };
  for (const [name, text] of Object.entries(files)) put(name, text);
  const plans = folder => Object.keys(files).filter(n => n.startsWith(`${folder}/PLAN_`)).map(n => n.slice(folder.length + 1));
  put("todo/README.md", `# todo\n\n## Currently open\n\n| Plan | What |\n|---|---|\n${plans("todo").map(row).join("\n")}\n`);
  put("research/README.md", `# research\n\n${plans("research").join("\n")}\n`);
  return root;
}

test("a stopped plan whose status also says 'all … done' is not reported as finished: the stop phrase lifts the totality verdict", t => {
  const status = "> Status: **stopped for re-review, 2026-10-28.** All four stories of E1 are done; E2 has not started.";
  const stopped = lifecycle(estate(t, { "todo/PLAN_x.md": plan(status) }));
  assert.equal(stopped.status, 0, stopped.stdout + stopped.stderr);
  assert.match(stopped.stdout, /clean/);
});

test("without the stop phrase the totality check still works", t => {
  const status = "> Status: **in progress, 2026-10-28.** All four stories of E1 are done; E2 has not started.";
  const found = lifecycle(estate(t, { "todo/PLAN_x.md": plan(status) }));
  assert.equal(found.status, 1, found.stdout + found.stderr);
  assert.match(found.stderr, /misfiled/);
});

test("the stop phrase lifts the totality verdict only — never a self-reported misfiling or `implemented`", t => {
  const admits = "> Status: **stopped for re-review, 2026-10-28.** All of it is done; it belongs in research/ now.";
  const misfiled = lifecycle(estate(t, { "todo/PLAN_x.md": plan(admits) }));
  assert.equal(misfiled.status, 1, misfiled.stdout + misfiled.stderr);
  assert.match(misfiled.stderr, /misfiled/);

  const promoted = "> Status: **implemented, 2026-10-28.** Stopped for re-review before the last story.";
  const promotedForm = lifecycle(estate(t, { "todo/PLAN_x.md": plan(promoted) }));
  assert.equal(promotedForm.status, 1, promotedForm.stdout + promotedForm.stderr);
  assert.match(promotedForm.stderr, /misfiled/);
});

test("the stop phrase counts only in the status block's first paragraph", t => {
  const allDone = " All four stories of E1 are done; E2 has not started.";
  const second = `> Status: **in progress, 2026-10-28.**${allDone}\n>\n> The plan is stopped for re-review.`;
  const found = lifecycle(estate(t, { "todo/PLAN_x.md": plan(second) }));
  assert.equal(found.status, 1, found.stdout + found.stderr);
  assert.match(found.stderr, /misfiled/);

  const first = lifecycle(estate(t, { "todo/PLAN_x.md": plan(`> Status: **stopped for re-review, 2026-10-28.**${allDone}`) }));
  assert.equal(first.status, 0, first.stdout + first.stderr);
});

test("a stopped plan with a plain status is clean", t => {
  const found = lifecycle(estate(t, { "todo/PLAN_x.md": plan(STOPPED), "todo/PLAN_y.md": plan(IN_PROGRESS) }));
  assert.equal(found.status, 0, found.stdout + found.stderr);
});

// ---- the other diagnostics still fire after the ledger check went ----

const IMPLEMENTED = "> Status: **IMPLEMENTED, 2026-10-28.** All of it shipped.";
const PLAN_ONLY = "> Status: **plan only, nothing implemented yet, 2026-10-28.** Scope: x.";

test("a clean estate is clean: an open plan in todo/, a promoted plan in research/, both indexed", t => {
  const found = lifecycle(estate(t, { "todo/PLAN_a.md": plan(IN_PROGRESS), "research/PLAN_b.md": plan(IMPLEMENTED) }));
  assert.equal(found.status, 0, found.stdout + found.stderr);
  assert.match(found.stdout, /clean/);
});

test("a plan with no status line is a `status` finding", t => {
  const found = lifecycle(estate(t, { "todo/PLAN_a.md": "# PLAN — a\n\nBody.\n" }));
  assert.equal(found.status, 1, found.stdout + found.stderr);
  assert.match(found.stderr, /^  status    todo\/PLAN_a\.md — no status line/m);
});

test("a plan in todo/ whose status says IMPLEMENTED is a `misfiled` finding", t => {
  const found = lifecycle(estate(t, { "todo/PLAN_a.md": plan(IMPLEMENTED) }));
  assert.equal(found.status, 1, found.stdout + found.stderr);
  assert.match(found.stderr, /^  misfiled  todo\/PLAN_a\.md — .*belongs in research\//m);
});

test("an unstarted plan in research/ is a `misfiled` finding", t => {
  const found = lifecycle(estate(t, { "research/PLAN_a.md": plan(PLAN_ONLY) }));
  assert.equal(found.status, 1, found.stdout + found.stderr);
  assert.match(found.stderr, /^  misfiled  research\/PLAN_a\.md — unstarted; it belongs in todo\//m);
});

test("a broken relative link between todo/ and research/ is a `link` finding", t => {
  const linking = `${plan(IN_PROGRESS)}\nSee [the old one](../research/PLAN_gone.md).\n`;
  const found = lifecycle(estate(t, { "todo/PLAN_a.md": linking }));
  assert.equal(found.status, 1, found.stdout + found.stderr);
  assert.match(found.stderr, /^  link      todo\/PLAN_a\.md -> \.\.\/research\/PLAN_gone\.md/m);
});

test("a todo/README.md table that differs from its folder is an `index` finding, both ways", t => {
  const root = estate(t, { "todo/PLAN_a.md": plan(IN_PROGRESS), "todo/PLAN_b.md": plan(IN_PROGRESS) });
  fs.writeFileSync(path.join(root, "todo/README.md"), `# todo\n\n## Currently open\n\n| Plan | What |\n|---|---|\n${row("PLAN_a.md")}\n${row("PLAN_ghost.md")}\n`);
  const found = lifecycle(root);
  assert.equal(found.status, 1, found.stdout + found.stderr);
  assert.match(found.stderr, /^  index     todo\/README\.md omits PLAN_b\.md/m);
  assert.match(found.stderr, /^  index     todo\/README\.md still lists PLAN_ghost\.md, which is not in the folder/m);
});

test("a promoted plan that research/README.md does not mention is an `index` finding", t => {
  const root = estate(t, { "research/PLAN_b.md": plan(IMPLEMENTED) });
  fs.writeFileSync(path.join(root, "research/README.md"), "# research\n");
  const found = lifecycle(root);
  assert.equal(found.status, 1, found.stdout + found.stderr);
  assert.match(found.stderr, /^  index     research\/README\.md never mentions PLAN_b\.md/m);
});
