---
id: "common.reliability"
load: "conditional"
tasks: ["implement","audit","deploy","benchmark"]
---
# Reliability — a process that must run 24/7 (MANDATORY)

No hangs, no leaks, no silent deaths, and every failure can be diagnosed from the log afterwards. The .NET
forms of these rules are in [../csharp/doctrine.md](../csharp/doctrine.md) § 8.

## Every wait has a ceiling

- Every outbound call (HTTP, database, external process), and every lock or semaphore taken on a request
  path, has a timeout or deadline. A framework default you rely on is a decision: name it (a default body
  size cap, server defaults).
- An infinite timeout is allowed only as a documented pair: the reason (a cold GPU compile is minutes of
  correct slowness) AND a detector that tells "slow but alive" from "wedged" (a progress heartbeat, a
  staleness watchdog, an activity stamp that something checks).
- Never take a blocking lock directly on an async worker thread: use `try_lock`, or move the work to the
  blocking pool.

## A timed-out child process is a killed child process

[security.md](security.md) requires exe + argv + timeout. The timeout also kills the WHOLE process tree; a
timeout that only stops waiting leaves an orphan that holds locks, handles and memory. Use ONE shared
launcher, with linked cancellation, a tree-kill and a typed outcome.

## Background work neither dies silently nor takes the host with it

- No unobserved fire-and-forget: every detached task ends in a catch-all that logs, and the host registers
  a handler for unobserved task faults as the last net.
- Loop exits are decided on typed outcomes, never on message substrings. Retry loops have backoff and a
  bound.
- A crash-recovery sweep exists AND runs, with its ownership check, as the first action at the startup of
  every host that owns the state.

## Where `try/catch` lives — the three boundaries

1. **Per independent unit.** A loop over independent units (queue items, legs, requests, timer ticks)
   wraps EACH unit in its own `try/catch` that records the failure on that unit and continues. One unit
   never ends the campaign.
2. **The whole unit body, setup included.** Creating the scope, resolving services and opening the
   connection are part of the unit; setup outside the `try` is the same crash through a side door.
3. **A catch-all at the outer edge of every detached execution** (a worker loop, a background task body, an
   event handler, a thread main) that logs. A list of expected types is not a guard.

Everywhere else, do not catch ([../csharp/doctrine.md](../csharp/doctrine.md) § 5): expected failures are
values, and an unexpected exception goes to the nearest unit boundary. Catch-log-rethrow padding and
catch-and-swallow are defects. Catch a specific type only where this layer handles it.

## Cancellation is real, shutdown is planned

- Cancellation reaches the leaf I/O call. A production path that opts out of cancellation says why, beside
  the code.
- Every host, CLIs included, wires Ctrl+C and SIGTERM into its root cancellation, so a planned stop leaves a
  resumable state, not a stranded one.

### A timeout is not a cancellation — and .NET spells them the same

"We gave up" (our own timeout) and "the caller gave up" are opposite facts. A handler tells them apart by
the state of the caller's cancellation, never by the exception type. If you own the wait, give up in your
own words (a typed value or a distinct exception), so no caller has to guess who quit.

## Before designing a lock, name the atomic operation it rests on

1. **Name it in the plan:** `mkdir` without `recursive`, `O_EXCL` on create, a conditional PUT, `SETNX`, a
   unique-index insert. A write followed by a read-back is not one. Without such an operation the design is
   advisory coordination, and says so where a caller reads it.
2. **Freshness is a heartbeat, not a deadline:** a holder that stops writing stops holding.
3. **Release is fenced:** the holder writes an id unique to the acquisition, and release removes the lock
   only while that id is there.
4. **State the residual race in the primitive's own header.**

## Everything that grows has an owner

- **Memory:** every cache, dictionary or list that grows with traffic is bounded or evicted (a capped ring
  buffer for a rolling window, an LRU for a cache).
- **Database:** an append-only table names its retention or rollup (for example 7 days raw, with an hourly
  rollup).
- **Disk:** every folder a host writes (logs, spools, artefacts) has a named retention owner
  ([logging-serilog.md](logging-serilog.md) § Retention).

## Transient faults are the weather, not an event

- Database access enables the provider's retry strategy, or records why not.
- A loop that calls a flaky dependency has a consecutive-failure circuit breaker: a dependency that is down
  fails the campaign in minutes, not after a full timeout for each remaining unit.

## Health endpoints tell the truth and never block

`/health` computes from live state (workers alive, queue depth, last success), never a constant, and does
no blocking work inline (no lock that can queue behind a build, no first-call hashing of large files).

## Paid work is written down as it is earned

When one unit of work costs money or minutes: (1) write after every unit, before the next one starts;
(2) record who produced it, so a restart skips what is done and a different producer redoes everything;
(3) write beside the file and move it over, because a move is atomic and a large write is not. A loop whose
loss would cost real money or an hour is resumable, or it is not finished.

## Boundary numbers are clamped

Every number a client sends is range-checked before arithmetic, and window math is checked or done in a
wider type. A number from a model's answer is client input: clamp or refuse line numbers, indices, counts,
offsets and paths as if a stranger sent them.

## Definition of Done

- [ ] Every new outbound call names its ceiling, or the documented pair: reason + watchdog.
- [ ] Every new background loop: body inside `try`, faults logged, typed exits, backoff, its sweep run at
      startup.
- [ ] `try/catch` sits on the three boundaries and nowhere else.
- [ ] Every new growth surface (memory, table, folder) names its bound or retention in the summary.
- [ ] Cancellation reaches the leaf I/O; the host handles Ctrl+C and SIGTERM.
- [ ] No handler tells "we timed out" from "the caller cancelled" by exception type; a wait you own gives
      up in its own words.
- [ ] Health reflects the new component's liveness when it has a failure mode worth seeing.
- [ ] Client-supplied numbers are clamped at the boundary.
- [ ] A lock names its atomic operation, expires on a heartbeat, fences its release, and states its
      residual race in its own header.
