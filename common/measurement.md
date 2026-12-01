---
id: "common.measurement"
load: "conditional"
tasks: ["benchmark"]
paths: ["**/RESULTS_*.md"]
---
# Measurement — a number you did not set up is a number about something else

Results are read months later by people who cannot re-run them. Rules 1 to 5 are MANDATORY.

1. **Pin everything you do not vary.** One variable per measurement. Prompt, model, seed, temperature,
   limits, concurrency and the product's own defaults are pinned in the harness, not in your head. Read
   back what was actually sent (the composed prompt, the request body, the environment) for at least one
   cell per arm. When arms are cheap, run A/A first: two equal arms must come out equal.
2. **Check an automatic metric against a hand-read sample (about twenty items) before you report its
   numbers.** When the metric shares a rule with production code, say so: a disagreement is then a product
   bug.
3. **A conclusion is no wider than the conditions measured.** An inferred mechanism is a hypothesis. Write
   results with their conditions, and say what the run does not settle.
4. **Write the prediction before the run,** and report observed against predicted. Finish a run in flight
   instead of stopping to ask. Report a partial run only with its missing cells named.
5. **Settle a claim about code by opening the file in the current tree, never from memory;** run it when
   the claim is about behaviour, and cite the file and line.
6. **A results document names** the commit or input under test, the harness path, the date, the pinned
   variables, and the machine when it matters (a GPU result is about that card).
