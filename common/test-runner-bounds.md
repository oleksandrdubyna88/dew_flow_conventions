---
id: "common.test-runner-bounds"
load: "conditional"
tasks: ["test"]
paths: ["tools/run-tests*","**/run-tests*","**/run_tests*","**/*shim*"]
path_tasks: ["implement"]
---
# Test runners and shims

## A runner bounds what a test file may start, and a shim never resolves to itself

A shim that finds itself through `PATH` runs itself without end, and the machine dies before any time
limit acts. Where a repository has a test runner of its own, or a test puts a shim on `PATH`:

1. **The runner bounds the processes of each test file, and reaching the bound FAILS the file** with a
   message that names the bound. The Linux kernel limit (`RLIMIT_NPROC`) counts every THREAD of the whole
   user, so the cap is the user's count at the start of the run plus a headroom: room for the user's other
   work, small enough that the machine survives. That limit is not per file and names nothing, so a watch
   on the file's own session (the file starts in a session of its own, or the runner's) makes the bound per file;
   it fires well below the headroom and signals only that session.
2. **A shim resolves the program it wraps once, at its FIRST install,** with its own folder removed from
   the lookup. It refuses a result inside that folder, compares REAL paths, and bakes the result in. A
   later install keeps that result; the shim never looks the program up at run time.
3. **The repository that owns the runner proves the bound** with a guarded fixture that forks without end:
   the file fails, the message names the bound, the user's process count comes back. The fixture is
   outside the folder the runner discovers, and it refuses to start unless told to AND the cap in force is
   the runner's own and enforced (not under root or the exempting capabilities).

What this does not give: a descendant that calls `setsid` leaves the watch, only the kernel cap bounds
it, and it can outlive the run. Root, the exempting capabilities, and a platform without such a limit
have the watch alone, which is weaker; so the fixture refuses there. The formula is a shape, not a
tested number.
