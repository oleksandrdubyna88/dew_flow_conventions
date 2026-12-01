---
id: "common.test-leftovers-detail"
load: "conditional"
paths: ["**/{O,o}wned*","**/*{L,l}eftovers*","**/{L,l}eftovers/**","**/*{S,s}weep*","**/janitor*","raw-temp-baseline.json","**/*Fixture*.cs","**/{docker-,}compose*.{yml,yaml}","**/{globalSetup,conftest}.*",".github/workflows/**","common/test-leftovers*.md","tools/lib/owned*.mjs"]
path_tasks: ["implement","test","audit","release","policy","pr"]
---
# Test leftovers — the specification

The author rules are `common/test-leftovers.md`; this is the specification for a helper, a sweep, a guard,
a fixture or a workflow that creates resources. The `## Tokens` registry lives only here.

<!-- core:begin -->
Whatever a test run, probe or measurement creates OUTSIDE its process (a container, a Docker volume or
network, a git worktree, a branch, a temp folder, a database, a schema, a queue, a store collection) is
**named** by one helper, **owned** by its run and its OS user, **removed** by that run, and **collected**
by that user's next run when this one was killed.

## 1. The name

`testsToDelete-<owner>-<repo>-<what>-<id>`, for example `testsToDelete-u1000-api-pg-k3f9a1`.

- **`<owner>`** is the token of the OS user whose process creates the resource. POSIX: `u<uid>` (`u0` is
  root's own scope, not every scope). Windows: `w<digits>`: the account name without its domain, ASCII
  `A`–`Z` lower-cased and nothing else changed, its UTF-8 bytes alone hashed with SHA-256, the first four
  digest bytes as a big-endian unsigned 32-bit integer in decimal without leading zeros. A hash collision
  gives no authority (§3). The grammar **`^[uw][0-9]{1,10}$`** is reserved; no `<repo>` token matches it.
  The one override, `TESTSTODELETE_OWNER` (a run in a container that uses the host's Docker), is checked
  against the grammar first, refuses when invalid, and never widens what the caller may delete.
- **`<repo>`** is the repository's token: `[a-z0-9]{2,12}`, not of the owner grammar, ONE constant per
  helper, a row of `## Tokens` before it is used. A match is anchored and case-insensitive,
  `^teststodelete[-_]<owner>[-_]<token>[-_]`, and nothing parses past the token.
- **`<what>`**: for a folder or worktree, anything the file system accepts except path separators, NUL and
  control characters (spaces and non-ASCII are allowed); never a leading `-`.
- **`<id>`**: random, 6 to 12 characters of `[A-Za-z0-9]`, lower case where the namespace folds case.
- At most **63 characters**. The helper computes the room for `<what>` and refuses a longer one before
  anything exists; it never truncates a finished name.
- **Three spellings:** `testsToDelete-`; `teststodelete-` where a namespace refuses capitals (image names,
  Kubernetes objects); `teststodelete_` where it refuses `-` (SQL identifiers; every separator is then
  `_`). Every guard, sweep and janitor matches all three.
- **A legacy name** has a second segment that is not of the owner grammar: the old form
  `testsToDelete-<repo>-<what>-<id>`. A version is read from that ONE segment, never by counting
  separators. A guard refuses code that produces one (§7); a sweep lists it and removes it only per §4.
- **What dies with its container needs no name.** A branch, clone or worktree in an owned folder, and a
  row, key, queue, index, schema or account in a store the run owns, carries no prefix. The prefix is on
  the OWN name of what lives in a shared namespace.

## 2. The helper

One module per test language, each holding the token ONCE; the guard checks that the constants are equal
and one row of `## Tokens`. The order leaves no window:

1. **Claim first:** write the owner record (§3) under the generated name with an exclusive create (`wx`,
   `FileMode.CreateNew`, a held lock, a registry row). A claim already there is another run's: draw a new
   id.
2. **Register the cleanup as the very next statement** (`using`/`DisposeAsync`, `Drop`, `t.after`,
   `finally`, `trap … EXIT`), inside a hook or a test whose teardown is registered first, never at module
   load (a runner that filters away every test of a file skips its hooks).
3. **Create exclusively** (`mkdir`, never a create that succeeds on an existing folder). A resource already
   there is another's: never adopt or remove it; write ONE warning, remove your claim only while it holds
   exactly what you wrote, and draw a new id.

An **unmarked** resource of the owner form is listed by §4, never removed. An **orphan claim** (its run
died between claim and create) is judged like any claim.

A library or child process that makes temp paths gets an owned folder: its data-path option, or `TMPDIR`,
`TEMP` and `TMP` in its environment.

Teardown removes **by the exact full name, never by the prefix**; never throws (in Rust never panics in
`Drop`); retries a bounded number of times (five tries 100 ms apart); on giving up leaves the resource
prefixed and claimed, writes ONE warning naming it, and returns. An `rm` as a test's last statement is not
a cleanup: a failed assertion skips it.

## 3. The owner

The owner record is **`<owner>:<host>@<os>:<pid>[:<start>[:<ns>]]`**, for a claim file, a lock reason and a
label alike:

- `<owner>`: the §1 token of the writing user (the override included).
- `<host>`: the DNS host name (`hostname`, `os.hostname()`, `Dns.GetHostName()`), never the NetBIOS name
  (`Environment.MachineName`, `%COMPUTERNAME%`); each run of `@`, `:` or whitespace written as ONE `-`,
  nothing trimmed, case kept, compared case-insensitively. Under WSL (`$WSL_DISTRO_NAME` set) add `~` and
  the distribution name, normalised alike (`devbox~Ubuntu`): distributions share a host name but not a pid
  space.
- `<os>`: `linux`, `macos` or `windows` (Windows and its Linux subsystem share a name, not a pid space).
- `<pid>`: the process whose lifetime bounds the resource (the runner's parent for a global setup, the
  script for what one script makes). In CI, only for a resource that outlives its step: the runner worker
  (`$PPID` of the step's shell; a script a step launches sees the step's shell as its `$PPID`); on a Windows bash step, from `/proc/$$/winpid` follow `ParentProcessId`
  past the `bash.exe` shims. `…@windows:1` is `unknown`. A persistent self-hosted runner is a machine like
  any other.
- `<start>`: only where the OS gives it without a child process per test process (a `/proc` read, a native
  API, one child per run for a host constant such as `getconf CLK_TCK`): the start as integer Unix seconds,
  UTC, from the OS record of the pid, never the writer's clock.
- `<ns>`: on Linux, only with `<start>`, the decimal inode of `/proc/self/ns/pid`.

The top of a run exports its record once as `TESTSTODELETE_RUN=<record>`; a child's helper uses it while it
is valid and names a LIVE run of the caller. A claim is ONE line (LF or CRLF) of at most **512 bytes**;
anything else is unreadable. The owner never lives inside the resource:

| Kind | Owner |
|---|---|
| folder | a sibling file `<folder>.owner` |
| worktree | the lock: `git worktree add --detach --lock --reason "<record>" <path> <ref>` (git ≥ 2.33). A folder with a `.git` FILE is a linked worktree, read through it (`gitdir:` → `<gitdir>/locked`); a lock that names nobody is unreadable |
| branch | none: it lives in an owned folder, or comes from `worktree add -b` for a prefixed worktree and goes with it |
| container, volume, network | `--label testsToDelete.owner=<record>`; a Testcontainers builder adds the same label |
| database, schema, queue, collection | **lock-owned**: a session-held named lock (`GET_LOCK`, an advisory lock) named after the resource, taken BEFORE it is created and held for its lifetime, on the store or on ONE lock server every sweeper of that kind asks. Else **marker-owned**: `<record>` and the creation time, written first, in a registry OUTSIDE the resource that no reset can wipe |

**The name selects, the kernel authorises.** A folder, worktree or claim file must be owned by the caller's
REAL uid, whatever `TESTSTODELETE_OWNER` says (on Windows the file's owner, bash `-O`); a claim file of
another uid is unreadable. A daemon's object has no kernel owner: its label is the evidence, and a shared
daemon is root-equivalent (use a per-user daemon where there is one). The owner in the name, in the record
and the caller's token are ONE, or the answer is `unknown`. An administrator sweeps another user's scope by
running as that user, never by naming it.

**Liveness** is `live`, `gone` or `unknown`. Lock-owned: held → `live`, free → `gone`. Else, in order: no
record → *unmarked* (listed, never judged); a record not exactly of the grammar, another owner, another
`<host>@<os>`, on Linux no `<ns>` or another one, an impossible pid (0, a sign, a leading zero, above
2^53, `windows:1`) → `unknown`; **no process with that pid → `gone`, the only `gone` there is**; a refused
or failed query, or `hidepid` → `unknown`; alive with no readable start → `live`; start times within
**2 seconds** → `live`, further apart → `unknown`. Uncertainty preserves. **The probe never signals**: on
Windows Python's `os.kill(pid, 0)` kills; use `OpenProcess`, `psutil.pid_exists` or
`tasklist /FI "PID eq <pid>"`.

## 4. The start-of-run sweep

`finally` and `trap` do not run on `SIGKILL`, so every repository that creates a resource kind sweeps it at
the **start** of its test run (the runner's first lines, `globalSetup`, a fixture constructor). The sweep:

- considers only its caller's owner and its own token, and only worktrees its own `git worktree list`
  shows; the rest is listed, never touched;
- deletes on **two keys, both required**. *Scope:* the name's owner, the record's owner, the caller's token
  and the kernel owner are one, and the token is its own. *Abandonment:* the record is `gone`, or a
  lock-owned store's lock is free and the sweeper holds it through the drop. Everything else is kept with
  its reason (`live`, `unknown`, unmarked, unreadable, legacy, foreign). It may keep more, never less;
- lets age **select**, never authorise: younger than **10 minutes** (created or last written; for a
  marker-owned store, the registry time) is left alone;
- removes **by identity at the moment of removal**: a daemon object by its captured id (a volume
  re-inspected just before); a folder by device, inode and re-read claim, after an atomic rename to the
  sibling `.<name>.teststodelete-quarantine-<pid>-<hex>`; a worktree under the same re-check with
  `git worktree remove --force --force`, **never renamed**; a branch by its captured tip
  (`update-ref -d <ref> <sha>`). What changed in between is kept and named. A quarantine left by a killed
  sweep is restored when its name is free, listed when it is taken, and never removed while it holds
  anything;
- lists a **legacy name** with the exact command, and removes one only when the kernel owner is the caller
  AND its old-grammar record (`<host>@<os>:<pid>[:<start>]`) is `gone` (a lock-owned legacy store: its old
  lock); a daemon's legacy object stays listed; never by age;
- **never fails the run**: an error is one line; the exit code is the tests'.

## 5. Containers

- **`docker run --rm`** for every container started by hand; a detached one whose starter was killed is
  collected by the sweep (by label) and the janitor. Teardown is `docker rm -f -v <name>`.
- **A Testcontainers fixture keeps the reaper on** (`TESTCONTAINERS_RYUK_DISABLED=true` is never set) and
  names its container with the prefix.
- **The carve-out:** a container whose logs, exit code or state are read after it exits runs without
  `--rm` only with ALL of: an exact prefixed `--name`; every named volume prefixed and listed; a remover
  **on every path** (a later step of the same job with `if: always()`, or a `trap … EXIT` set BEFORE the
  `docker run`), after every line that reads the container (`docker logs|cp|inspect|wait|exec|diff`);
  exact commands (`docker rm -f -v <name>`, then `docker volume rm <volume>` each); and it **never decides
  the verdict** (`continue-on-error: true`, or `|| true` per command in the trap).

## 6. Stores

A run that can own its store does: a per-run database or schema `teststodelete_<owner>_<repo>_<what>_<id>`,
queue name or key prefix. Against a store it does not own, a test only reads; to write, it starts its own.
It never "cleans up" there. Clearing a shared store is exempt from the name only in two shapes (§7):

- **(a) A long-lived shared store**, where its creation or configuration carries
  `testsToDelete-exempt: shared-store …` naming the endpoint and the store, saying the reuse is intended,
  and naming after `lock:` the enforced lock that serialises every reset (`GET_LOCK`, `pg_advisory_lock`,
  or an OS file lock when all runs are on one machine). No lock, no exemption. A reset wider than the run's
  own names (a logical database or namespace it does not own exclusively, a shared-name database) is never
  exempt; a per-run, prefixed one is dropped whole by its teardown.
- **(b) A database, schema or namespace inside a disposable container** the run or its job owns (a
  Testcontainers container, a workflow `services:` container), exempt from the name and from its own
  teardown: the container is prefixed, under the reaper, never reused, and disposed (a job names the
  service in the workflow). Marker:
  `testsToDelete-exempt: container-scoped — <what> lives and dies with <fixture or job>`
  (`common/test-leftovers-exemptions.md`).

## 7. The guard

A test over the repository's own test trees, scripts and CI is red on each class below outside the helper,
and red with exit 2 when it **scanned nothing**:

| class | finding |
|---|---|
| `raw-temp` | an API that makes a temp path (`mkdtemp`, `tmpdir()`, `TEMP`/`TMP`/`TMPDIR`, `GetTempPath`, `Directory.CreateTempSubdirectory`, `Path.GetTempFileName`, `temp_dir()`, `mktemp`); not `RUNNER_TEMP`, which is job-scoped and which a helper uses as its temp root under Actions |
| `raw-worktree` | any `worktree add` |
| `docker-run` | a `docker run` with neither `--rm` nor the complete carve-out (§5) |
| `docker-name` | a `--name`, `volume create`, `network create`, `WithName`, compose `-p`/`--project-name` or `COMPOSE_PROJECT_NAME` not in the owner form; an image tag only where a test step builds it |
| `legacy-name` | a literal or constant that builds a legacy name (§1) |
| `owner-blind` | a pattern, glob or filter on the prefix with no owner segment right after it, literal or through a variable the same file assigns. No exemption; the one pass is the shipped janitor's inventory line, by file, line and hash |
| `shared-store` | a `DROP`, `TRUNCATE`, `FLUSH` or delete-all on an unprefixed name without exemption (a) |
| `ryuk-off` | `TESTCONTAINERS_RYUK_DISABLED` set to true; no exemption |

**The exemption:** a comment on the line or the line above, `testsToDelete-exempt: <class> — <reason>`;
any class but `ryuk-off` and `owner-blind`; a reason of at least ten characters and three words, not a
placeholder (*needed*, *see above*, *todo*); `lock:` for `shared-store`. A malformed one is a finding of
class `exemption`. The kind `container-scoped`: `common/test-leftovers-exemptions.md`. **The `raw-temp`
baseline** for a runner that makes an owned, claimed run folder (§2): `common/test-leftovers-baseline.md`;
no exemption clears a `baseline` finding.

## The janitor

The host-wide sweep (every user, token and kind) is ONE shipped, tested script, `tools/janitor.sh`; a
repository may start it, never re-implement it. It inventories every scope and removes only in its
caller's, under the two keys of §4. It sweeps no images and no stores: their creator sweeps them beside the
fixture (a per-run image by the `testsToDelete.owner` label on `docker build`, lower-case spelling).
Contract: `common/test-leftovers-janitor.md` and `tools/janitor.sh --help`.
<!-- core:end -->

## Tokens

<!-- owns: coai — the registry must name the token a repository actually uses, and that one is its product's name -->

A token is a row here before a helper uses it. This public repository lists only its own family; the private
twin carries these rows beside its own and checks that every token is unique, so a row's wording is frozen
(its check is a line compare). No token matches the owner grammar of §1.

| token | family | repository |
|---|---|---|
| `conventions` | dew_flow | the shared-rules repository |
| `creds` | dew_flow | the developer-credentials server and extension |
| `mcp` | dew_flow | the MCP server |
| `sidecar` | dew_flow | the embedding sidecar |
| `coai` | dew_flow | the multi-model review extension and server |
| `bench` | dew_flow | the measuring harness |
| `qln` | dew_flow | the code-search product |
| `r9700` | dew_flow | the R9700 vLLM tuning toolkit |

<!-- core:begin -->
## Never

- Never widen a match beyond the anchored prefix, owner and token (no `test*`, no `tmp*`, no unanchored match).
- Never sweep another owner's scope, root included; `u0` is a scope, not a master key.
- Never delete on a name alone, on age, on a missing record, or by a name read earlier: only a `gone` record, re-identified now.
- Never sweep with a variable that can be empty (`rm -rf "$DIR/"*` with `$DIR` unset deletes from the root).
- Never give the prefix to something that must survive the run.
- Never tear down by the shared prefix; never let a start-of-run sweep fail the run.
- Never drop `--rm` without the complete carve-out.
- Never put the owner inside the resource, where the test under it can see it.
- Never let a producer emit the owner form on a machine that several OS users share while an owner-blind or age-based sweeper is enabled anywhere on it (`tools/sweeper-scan.mjs` lists them; evidence it cannot read counts as one); a rollback disables sweeps and never restores owner-blind deletion.

## Definition of Done

- [ ] Everything the run created outside its process is named by the helper, claimed first, and removed by the run by its exact name.
- [ ] Every container started by hand ran with `--rm` or under the complete carve-out; the reaper stayed on.
- [ ] The repository's start-of-run sweep collects its own token on the two keys of §4; its guard is red on every class of §7 and on a scan of nothing.
- [ ] Every shared store a test clears is per run, or carries exemption (a) with its lock, or (b).
<!-- core:end -->
