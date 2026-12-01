---
id: "common.http-contracts"
load: "conditional"
depends: ["common.testing"]
tasks: ["http","release"]
paths: ["**/*.http","**/*Endpoints.cs","**/Controllers/**","**/routes/**","**/Program.cs","**/*{Route,route,Router,router}*","**/*{Handler,handler}s*"]
path_tasks: ["implement","audit","test"]
---
# HTTP contracts — an `.http` file per route group, run before every release (MANDATORY)

An `.http` file is the request as a client sends it: routing, path grammar, verb, binding, auth, status and
serialized shape, which no in-process test sees ([testing.md](testing.md), *TWO IMPLEMENTATIONS*).

## Where the files live

`http/<group>/` at the repository root, one folder per group, even for one route. The group is what the
framework groups by: a controller; a `MapGroup`; for a flat minimal API the shared path prefix
(`/api/shares/**` → `http/shares/`); a nested Rust `Router` or its prefix; else the part a person names
when asked "which part of the API is this". Inside, split by purpose (`happy.http`, `errors.http`). One
`# @name <snake_case>` per request, unique across the tree.

## What every endpoint gets

1. The happy flow, asserting the status AND the shape.
2. One request per error status that the endpoint returns by its OWN decision (unauthenticated, forbidden,
   not found, malformed, conflict, over the limit).
3. A declaration of what is not covered. A branch reachable only with the store down, the network gone or
   the disk full is out of scope: no harness, no mock, one line: `# @uncovered 503 — reached only when the
   store is down`. A route out of reach is declared by verb and path (`# @uncovered GET /api/x/{id} —
   <reason>`, the reason may wrap onto `#` lines); the coverage check counts it as declared.

**`# @prod`** marks a request that reads and changes nothing (no writes, deletes, invitations, quota or
rows left behind). Tag every read-only, side-effect-free request `# @prod`; nothing else. Untagged is not safe. Only the `@prod` subset runs against a live deployment
([release-deploy.md](release-deploy.md)); everything else runs against a stack you started.

## When

- A new endpoint ships with its `.http` in the same commit.
- A change to the route, verb, auth, set of statuses or shape updates it in the same task.
- Backfill goes per group, when you touch the group; the coverage check moves from `--warn` to failing
  when the groups are done.
- A stdio tool surface (an MCP server) gets no `.http` files: its contract is the tool schema, its surface
  fingerprint and its `VERSIONING.md`.

## Running them

Headless runs use httpyac on the same files (`?? status == 404`, a `{{ … }}` script block for what a
matcher cannot say). Before every release the whole suite runs against a stack started for it; the verdict
is the exit code, never the log:

```bash
npm install --save-dev httpyac@6.16.7
node .agents/conventions/tools/http-run.mjs
node .agents/conventions/tools/http-run.mjs --tag prod --target https://live.example.com
```

| Exit | Meaning |
|---|---|
| `0` | pass |
| `1` | contract regression: the API answered differently than the suite requires |
| `3` | environment: the stack did not start or nothing answered; the contract was NOT exercised |
| `4` | configuration: fix the named piece and run again |
| `5` | no valid report: the run proved nothing |

`http-run.mjs` always passes `--all` (without it httpyac can hang on an interactive picker); `--name` is
ignored with `--all`, so `--tag` builds a filtered tree. `http-coverage.mjs` checks that every route has a
request, from the application's route table (`--routes`) or a text scan of C# `Map*` and Rust `.route(`
calls. It cannot see other servers or computed paths; a repository with such a surface says so in
`http/README.md` and names what covers it.

## Never

- Never assert only a status where the response has a shape.
- Never tag a mutating request `# @prod`.
- Never report an environment failure as a contract regression, or the reverse.
- Never weaken an assertion, or change production code, to make a suite green.
