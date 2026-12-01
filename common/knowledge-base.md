---
id: "common.knowledge-base"
load: "always"
---
# Knowledge base — `research/` describes the system as it is (MANDATORY)

- `research/architecture.md`: overview, container diagram, cross-cutting concerns, module map.
  `research/module_<name>.md`: one module — purpose, Mermaid diagram, entities, entry points, dependencies.
  A sentence about something that does not run is a bug in the file.
- Every repository has `research/module_tests.md`: the scenario harness and its flows
  ([scenario-tests.md](scenario-tests.md)).
- **Session start:** read `research/architecture.md` and the relevant module doc before you change anything.
- **When a change alters behaviour, an interface, an entity or a dependency:** in the same task, update the module
  doc (and `architecture.md` when modules or repositories interact differently) and its Mermaid diagrams, which
  must render.
- **After every change:** run the plan completion check of [planning-docs.md](planning-docs.md).
- **Before you answer:** check that the code and the diagrams agree, and fix a mismatch first.
- **When you shorten any text** (a rule, a note, a changelog line, a docblock, a `research/` update): keep its
  qualifiers over its examples; name no version, sha, count or path that moves; read the short form as someone who
  never saw the long one; confirm a note is really redundant before you delete it
  ([rule-ownership.md](rule-ownership.md) § Shortening a rule).
