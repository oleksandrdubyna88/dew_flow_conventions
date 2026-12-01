---
id: "rust.doctrine"
load: "conditional"
paths: ["**/*.rs","**/Cargo.toml"]
---
# Rust doctrine

## 1. Toolchain and features

Edition 2021 or later. GPU execution providers are compile-time features. CI builds with `--locked`, and only the features its runners can build.

## 2. Expected failures are values

`Result` end to end, with typed errors; never a panic for an expected failure. `anyhow` only at the binary edge (`main`, startup). Wire-visible errors are typed and map to one HTTP shape. A panic in `spawn_blocking` is a bug and answers 500: tell `JoinError` from `Err`, and put the panic payload in the response.

## 3. `expect` states its invariant

Production `.expect()` only where an invariant makes the failure unreachable, with that invariant in a comment at the call. Tests may `unwrap`.

## 4. The reactor never blocks

CPU-bound work, inference and file I/O run in `spawn_blocking`. Do not carry borrows into the closure. Observe every `JoinHandle`, so a task that dies is logged.

## 5. Locks refuse, recover and log

A request-path `Mutex` is try-lock-or-refuse, never a queue behind a stuck holder; a stuck worker makes `/health` report `wedged`. Every poison recovery calls `clear_poison()` and logs; never skip silently.

## 6. RAII for invariants across phases

An invariant that must hold across two phases (for example build and first use) is a guard object held for the whole span.

## 7. Layout and tests

One concern per file. Unit tests in `#[cfg(test)]` next to the code; test names state guarantees; `cargo test` is the runner.

## 8. Comments carry the why

Comments state constraints and invariants, not what the line does. Each pin and deliberate non-default in `Cargo.toml` has its reason next to it.

## 9. Logging and numbers

Logging is `tracing`, per [../common/logging-serilog.md](../common/logging-serilog.md). A numeric engine ships a canary: a committed reference output, compared at startup.
