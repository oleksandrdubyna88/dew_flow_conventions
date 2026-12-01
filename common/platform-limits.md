---
id: "common.platform-limits"
load: "conditional"
tasks: ["release"]
paths: [".github/workflows/**","**/*Socket*"]
path_tasks: ["implement","test"]
---
# Operating-system limits — probe, count bytes, one constant (MANDATORY)

An OS limit (for example the `sun_path` length of a unix socket) is enforced in code you did not write, on a platform you may not run.

1. Probe the limit on each platform. Documentation, exception messages and memory often give the field size, which includes the NUL terminator (Linux `sun_path` accepts 107 bytes, not 108).
2. Count encoded bytes (`Encoding.UTF8.GetByteCount`), never characters (`Length`).
3. A method that promises an answer (`bool`, `T?`, an outcome) answers for every input. It never lets the argument validation of a library below it escape. Validate at your own boundary, or catch that exact type and say why in the `when` clause.
4. One immutable named constant, in the adapter that owns the resource. Every guard and every message reads it; no call site keeps a literal.
5. Map each platform to its probed value explicitly, with no default branch. Resolve it when the adapter is constructed, so an unprobed platform fails there with a clear message.

## Tests

Test the largest accepted length, the first refused length, and that the user message names the real limit. The refused fixture is the accepted character count with one multi-byte character, and the test asserts that its byte count and character count differ. An all-ASCII fixture cannot fail.

Each platform you ship a binary for runs its tests on every pull request: see [release-deploy.md](release-deploy.md).
