---
id: "common.one-road-in"
load: "conditional"
tasks: ["audit","plan","implement","docs","policy","test","git","pr","release","deploy","dependencies","http","gpu","benchmark","logging","storage","ui"]
---
# One road in, and observed working (MANDATORY)

A decision applied at some of its sites, or a control nobody saw working, protects nothing.

## A decision lives on one road in

This holds for protective measures (escaping, sanitising, an access check) and for every other decision that
must hold everywhere (a fallback, a normalisation, a list of known names).

1. **Put it in the function everyone calls** — the one that builds the key, the path or the markup, and the only
   way to build one — not in each caller.
2. **Find the sites mechanically.** Grep for the shape (the literal it produces, the flag it reads, the fallback it
   substitutes), not for the places you remember. Match across lines when the shape can span lines.
3. **Write the scan before the fix.** Its first failure is your work list.
4. **Leave the scan behind as a test** that fails naming file and line, with a companion that proves it still finds
   a known case ([testing.md](testing.md)).
5. **A review finding reports a shape, not a site.** Sweep for the class in the same task; the enumeration is the
   deliverable, not the one fix.
6. **Ask whether the SITE is safe whatever value it is given**, not whether today's value is safe.
7. **Say which method you used.** "I checked" is not a method. Settle a claim about code by opening the file,
   never from memory.

## A delegated control is a request until observed

An `ssh` or `sshd` option, a database or kernel setting, a header the peer must honour, a container option, a
mode you request instead of set: the receiver decides whether it takes effect.

- Test the effect on a real receiver, not the presence of the flag in your argv.
- Until you have observed it, write what you asked for ("we pass X"), not what it achieves.
- Where you cannot set the effect yourself, check it at run time and warn, naming the setting responsible.
- Delete a measure that does nothing; it is where the next reader stops checking.
