---
id: "common.test-leftovers-janitor"
load: "conditional"
tasks: ["audit","release"]
paths: ["tools/janitor.sh","**/janitor*"]
---
# The leftover janitor — `tools/janitor.sh`

<!-- core:begin -->
The one host-wide sweep of `common/test-leftovers.md` (its specification: `common/test-leftovers-detail.md`
§1–§4). ONE implementation, shipped and tested in the rule repository; a wrapper may start it, nothing
re-implements it or drops a part of it. Invocation, options, output lines, exit codes and what a copy must
keep: `bash tools/janitor.sh --help`.

- Run it as the user whose leftovers are meant, from inside the repository it sweeps, `--dry-run` first.
  No option names an owner; an administrator runs it as that user (`sudo -u`, `runas`).
- On Windows run it from Git for Windows' bash, never from WSL's bash or through WSL interop. It stays a
  dry run unless `JANITOR_WINDOWS_E2E_GREEN` is set, which a person does only where the Windows end-to-end
  check of `tools/janitor.test.mjs` passed on that machine.
- Read the exit code: 0 clean; 3 something in your scope was skipped (read each `skipped:` line); 1 and 2
  are failures, never a clean machine.
- Never add an option that names an owner or a mode that sweeps every scope; never delete on a name or
  age alone, or by a path or id not re-checked after the capture.
<!-- core:end -->
