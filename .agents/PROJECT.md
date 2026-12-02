---
requires: ["research/architecture.md"]
---
# Conventions project instructions

This repository owns the shared rules and the Node tools for the dew_flow repositories. It is the source
repository: the resolver is `tools/rules.mjs`, the entry is `ENTRY.md`, and there is no nested conventions
submodule; consumers must use a clean pinned submodule. Editing discipline, consumers and promotion: `README.md`. Tools: `research/module_tools.md`.

- Install: `npm ci --ignore-scripts`. Check: `npm test`, `npm run check`.
- Run the suite in WSL when path handling changes.
- Shared rules are advisory; runtime permissions and host instructions keep their priority. Validate behaviour in
  a bounded smoke run, never from loader output.
- Do not fold the unrelated product-audit backlog into a rule-delivery change.
- Open work: `todo/README.md`. The last cleanup and its follow-ups: `research/PLAN_conventions_cleanup.md`.
