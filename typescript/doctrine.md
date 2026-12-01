---
id: "typescript.doctrine"
load: "conditional"
paths: ["**/*.ts","**/*.tsx","**/*.mts","**/*.cts"]
---
# TypeScript doctrine

## 1. No `JSON.stringify` output inside a `<script>` element (MANDATORY)

An HTML parser ends a script at the first `</script>`, also inside a string, and `JSON.stringify` does not escape `<`. Use the one JSON-for-script escaper of the repository (it also escapes `<!--`): no `.replace()` at a call site, no second escaper. A scan test fails on any `${JSON.stringify(…)}` in a template literal; a repository that renders a webview adds it first.

## 2. A backtick inside a template literal ends it — including inside a comment

A CSS or JS comment in a template literal is string text: one backtick ends the literal, and the error shows lines later. Write names plainly or in single quotes. A test parses every generated page variant.

## 3. An `as` cast turns off type checks

A fixture `{ … } as T` hides a new required field of `T` until run time. Use a typed factory `function options(overrides: Partial<T> = {}): T` without `as T`. If a cast stays, search for it when you add a required field. The same applies to `as never`, `as unknown as T` and `@ts-expect-error` in fixtures.

## 4. `tsc` emits despite errors — so a green suite can be green against stale output

Without `noEmitOnError`, a failed compile still writes `out/`. Run a clean `tsc` and read its exit code before you report a test result. If you leave a file red in a shared checkout, say so; if you find one, say so — never name whose it is. Build in place, never with `--outDir`.
