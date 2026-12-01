---
id: "common.reuse-first"
load: "conditional"
tasks: ["plan","implement","docs","policy","test","pr","release","deploy","dependencies"]
---
# Reuse first — look before you build (MANDATORY)

Before you write anything new (service, helper, script, fixture, prompt, UI panel), answer in this order:

1. **Can I reuse it as it is?** Search for the capability, not for the name you planned. If it exists and fits, call it. A second implementation is a defect.
2. **Can I make it reusable?** In this order: widen it (optional parameter, overload, seam); extract the shared part; split a unit that does two jobs; move it to a shared project. Write a new one only when all four are wrong, and say why in your summary.
3. **What is the style of the nearest code?** Read it first. If it is good, follow it. If it is bad, write the new code well, then describe the old code as it is and as it should be, and ask whether to redo it.

A decision that must hold everywhere lives on one road in: [one-road-in.md](one-road-in.md).

## Never

- Copy code "for now" to unify later, or write a helper before you search.
- Rewrite neighbouring code that you were not asked to change.
- Copy a pattern that you can see is wrong.
