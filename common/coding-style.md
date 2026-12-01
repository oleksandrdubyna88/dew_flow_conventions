---
id: "common.coding-style"
load: "always"
---
# Coding style

- **Immutable data.** Return a new copy with the change; never change an object in place.
- **Small units.** Files 200–400 lines, 800 at most; functions under 50 lines; nesting at most 4 levels.
  Split by extracting a named unit with its own job, never with a `partial` (or its equivalent). Organise by
  feature, not by type.
- **Errors.** Handle them at every level and never swallow one. Expected failures are values, not exceptions
  (the C# shape: [../csharp/doctrine.md](../csharp/doctrine.md)); where `try/catch` goes:
  [reliability.md](reliability.md). UI text is friendly; server logs carry the detail.
- **Input.** Validate at the system boundary, before use. Never trust external data (API responses, user
  input, files). An unknown name fails and lists the legal values — no silent fallback.
- **Readable and cohesive.** Clear names; high cohesion, low coupling; fail fast with a clear message.
- **No hardcoded values.** Use constants or configuration.
- **User-facing text is English**: CLI output, API messages, UI, commit messages, documentation.
- **Absent is not zero.** A value that could not be measured shows as `—` and carries a "known" flag; a total
  skips it instead of counting it as nothing.
- **Reported is not configured.** Show as fact only what the thing itself answered; a value read from
  configuration says so.
