#!/usr/bin/env node
/**
 * The audit ledger is checkable, or it is decoration.
 *
 * `common/reliability.md` was written from a four-repository audit that cited `repo · path:line` for every finding. A
 * shared rule names no product and carries no event history, so those addresses live only in
 * `research/reliability-audit-2026-08-16.json`: a record of what was true on the audit date, kept beside the rule and
 * never loaded as policy. These cases keep that record whole and keep the addresses out of the rule.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

import { folded } from "./lib/rule-body.mjs";
import { findingsIn } from "./ownership-check.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ledger = JSON.parse(fs.readFileSync(path.join(root, "research/reliability-audit-2026-08-16.json"), "utf8"));
const rule = folded(fs.readFileSync(path.join(root, ledger.rule), "utf8"));

test("the audit is whole: every finding it recorded is still in the ledger", () => {
  // Duplicate ids were checked and absence was not, so deleting an entry left the suite green while
  // the evidence for one finding was gone — in the file whose only job is that it survives.
  const expected = Array.from({ length: 23 }, (_, index) => `R-${String(index + 1).padStart(2, "0")}`);
  assert.deepEqual(ledger.findings.map((finding) => finding.id), expected,
    "the ledger holds R-01 to R-23, in order — a finding is not removed or renumbered");
});

test("every entry keeps what makes the evidence checkable", () => {
  const seen = new Set();
  for (const finding of ledger.findings) {
    assert.match(finding.id, /^R-\d\d$/, "a finding needs a stable id");
    assert.ok(!seen.has(finding.id), `${finding.id}: duplicated id`);
    seen.add(finding.id);

    assert.ok(Array.isArray(finding.was) && finding.was.length > 0,
      `${finding.id}: the address it had is the whole point of this file`);
    for (const address of finding.was) {
      assert.match(address, /^dew_flow_[a-z0-9_]+( · .+)?$/,
        `${finding.id}: an address names the repository it was in`);
    }
    assert.ok(finding.evidence.split(" ").length >= 8, `${finding.id}: evidence, not a label`);
    assert.ok(finding.cost.trim().length > 0, `${finding.id}: what it cost is why the rule is believed`);
    assert.match(finding.date, /^\d{4}-\d{2}-\d{2}$/, `${finding.id}: evidence is evidence AS OF a date`);
  }
});

test("the addresses live here and nowhere in the rule", () => {
  // The other direction, and the one that matters to the programme: the rule must not carry the
  // address back. Checked against the tool the whole corpus is checked with, so the two cannot
  // disagree about what counts as a product reference.
  assert.deepEqual(findingsIn(rule, ledger.rule), [],
    `${ledger.rule} carries a product reference again — the ledger is where an address goes`);

  for (const finding of ledger.findings) {
    for (const address of finding.was) {
      assert.ok(!rule.includes(address), `${finding.id}: ${address} is back in ${ledger.rule}`);
    }
  }
});
