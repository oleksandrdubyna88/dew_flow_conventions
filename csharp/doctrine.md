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

## 8. Hosts, cancellation and timeouts

The .NET forms of [../common/reliability.md](../common/reliability.md):

- A `BackgroundService` iteration does everything inside its `try`, `CreateAsyncScope()` and
  `GetRequiredService<T>()` included: an exception that escapes `ExecuteAsync` stops the WHOLE host under
  the default `BackgroundServiceExceptionBehavior.StopHost`. Choose the behaviour per host, explicitly. The
  ownership-checked recovery sweep is the first thing in `ExecuteAsync`.
- No `Task.Run` whose fault nobody observes; every host registers `TaskScheduler.UnobservedTaskException`.
- A drain loop wraps each unit in its own `try/catch`: a transient `NpgsqlException` fails that unit, not
  the campaign. EF/Npgsql enables `EnableRetryOnFailure`, or the code says why not.
- `CancellationToken` reaches the leaf I/O call; `CancellationToken.None` on a production path has its
  reason beside it. Every host, CLIs included, wires `PosixSignalRegistration` or
  `Console.CancelKeyPress` into its root token.
- A timeout is not a cancellation, and .NET gives both one type family:

| what happened | exception | the token |
|---|---|---|
| the caller gave up | `OperationCanceledException` | `IsCancellationRequested == true` |
| we gave up (`HttpClient.Timeout`, a linked `CancelAfter`) | `TaskCanceledException`, a subclass | not cancelled |

So `catch (Exception ex) when (ex is not OperationCanceledException)` also excludes OUR timeout, the case
the catch exists for. Filter on the token's state, never on the type:

```csharp
catch (TaskCanceledException) when (!cancellationToken.IsCancellationRequested)
```

A wait you own reports its own timeout as a typed outcome or a distinct `TimeoutException`, never as
`OperationCanceledException`. A process wait that throws on timeout (`WaitForExitAsync`) must kill the
process tree before it gives up.
