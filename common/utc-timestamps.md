---
id: "common.utc-timestamps"
load: "conditional"
tasks: ["storage"]
paths: ["**/Migrations/**","**/*.sql","**/*DbContext*.cs"]
path_tasks: ["implement"]
---
# UTC in storage, local time only where a person reads it (MANDATORY)

1. Every stored instant is UTC: Postgres `timestamptz`, written as UTC. In .NET, `DateTimeOffset` with offset zero or `DateTime` with `Kind.Utc`, never `Unspecified`.
2. No ambient `Now` or `Today` in code that writes data or that a test must pin. Use an injected `TimeProvider.GetUtcNow()`.
3. A calendar day (a JSON `"yyyy-MM-dd"`, a date input, a `--since` argument, a CSV date) is a day, not an instant. Stamp it as UTC at the boundary, `new DateTimeOffset(value.DateTime, TimeSpan.Zero)`. Never convert it: conversion moves it by the offset of the reading machine.
4. Convert to local time once, on the way out, in the UI or the CLI. Nothing else converts.
5. Compare days in one named function that all callers use. Never compare instants when the question is about a day.
6. Fix a display problem in the display, never in storage.
7. Before you fix shifted rows, record the row count and the fingerprint: a day column whose time is not `00:00`.
