---
id: "common.rule-ownership"
load: "conditional"
tasks: ["policy","docs"]
paths: ["common/*.md","csharp/*.md","rust/*.md","typescript/*.md"]
---
# Shared rules: no product names, only rules (MANDATORY)

A sentence true of only one product belongs in that product's repository.

## The one-second test

Would another repository still need this sentence if the named one did not exist? Yes: write it
without the name. No: move it to the repository that owns it, in the same task. Test each sentence,
not the file.

A rule holds rules. No dates of events, incidents, measurements or history; the why is at most one
sentence; evidence lives in git history and `research/`.

Never name a repository, a repository path or a line number in a shared rule. Never keep a list of
repositories in a rule; the list is in [README.md](../README.md) § *Consumers*.

## Where product material goes

- A repository with `.agents/`: `.agents/rules/**`, with an id that starts with `local.`. A
  repository not migrated yet: its own `CLAUDE.md`.
- A local rule may name its product and may narrow a shared rule (say which). It never copies one:
  [`gate-snippet-check.mjs`](../tools/gate-snippet-check.mjs) fails on a copy.
- Local may depend on shared. Shared never `depends:` on a `local.*` id: where that id is missing,
  the loader stops with `Missing rule dependency`.
- This rule's `paths` skip `.agents/rules/**` on purpose.

## When the name is the instruction

Keep a name a session must type; without it the sentence cannot be followed. Declare it in the file
that uses it, one marker per token, with a reason: `<!-- owns: <token> — <why> -->`. A marker without
a reason is refused. A token matches exactly: a product name does not cover a tool name built from it.

Only three kinds qualify: a tool surface every repository calls, a shared service hosted by one
repository, and the family's own brand (a contract every repository implements). A name that is only
inconvenient to generalise does not qualify. Never add a marker to avoid a rewrite.

The patterns the check uses are at the top of [`tools/ownership-check.mjs`](../tools/ownership-check.mjs).

## Shortening a rule

When any text is restated shorter (a rule, a note, a changelog line, a docblock, a `research/` update), the caveat
goes first, and the short form then reads as permission.

- Keep the qualifier over the example.
- Name no version, sha, count or path that moves; point at the command that gives the current value.
- Read the short form as someone who never saw the long one. If they can follow it into the failure
  the original prevented, it is wrong.
- Deleting a note as "redundant with the rule" is a claim to check: confirm the rule carries every
  caveat the note did.

## Definition of Done

- [ ] Every added sentence passed the one-second test; what failed it moved to its owner.
- [ ] No shared rule `depends:` on a `local.*` id.
- [ ] Every remaining product name has an `owns:` marker with a reason.
- [ ] `node tools/ownership-check.mjs` passes, and `tools/ownership-baseline.json` does not exist:
      no baseline is the armed state.
