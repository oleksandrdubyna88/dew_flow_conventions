---
id: "csharp.doctrine"
load: "conditional"
paths: ["**/*.cs","**/*.razor","**/*.csproj"]
---
# C# doctrine

## 1. Language & runtime

.NET 10, latest C#, `TreatWarningsAsErrors`. Use current syntax: primary constructors for DI, collection expressions (`[]`, `[.. a, .. b]`), `required`, `field`, `await cts.CancelAsync()` in async code, `PeriodicTimer` in place of `System.Threading.Timer`.

## 2. Records for data, classes for services

`record` for data: positional for immutable values, `record class` with `init` for config shapes. `class` only for stateful services and types with identity.

## 3. No primitive obsession

A business concept is a typed value (`CommitSha`, `Email`), not a `string` or `int`. Parse it in a static factory that returns a result, never in a throwing constructor. IDs at HTTP, JSON and JS-interop edges may stay `string`, but not across service boundaries.

## 4. No null in business logic

Return `[]`, `string.Empty` or a typed empty value. "Not captured" and "empty" are different states: use a flag-and-reason record, never a zero for unknown. Allowed nullables: JS-interop references, optional cancel tokens, real "not found" returns, optional `RenderFragment?`.

A deserializer does not run your defaults. A field that the client omits is `null`, in a positional record and in an `init` property with an initializer under the source generator.
1. Normalise where the value is read, in one property, not at one call site.
2. Find every unguarded read of a client field, fix them all, and keep the scan as a test ([one-road-in.md](../common/one-road-in.md)).
3. A test asserts the refusal or default that should happen, never the 500.

## 5. Expected failures are values, not exceptions

One `Outcome<T>` per repository; a closed record hierarchy (private constructor, nested `sealed record`s) when a failure has several cases. Never `throw` for control flow, and never a per-call `(bool ok, T value, string reason)` tuple. Infrastructure failures throw: log with the exception as the first argument, and rethrow unless this layer recovers.

## 6. Pure functions, small methods

`private static` where a method reads no state (Blazor lifecycle methods exempt). Cyclomatic complexity ≤ 4: extract, or use a switch expression.

## 7. Immutability in contracts

Return new values; never mutate. Public contracts expose `IReadOnlyList<T> { get; init; }` defaulting to `[]`, never `List<T> { get; set; }`.
