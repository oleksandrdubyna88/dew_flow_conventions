---
id: "common.dependencies"
load: "conditional"
tasks: ["dependencies"]
paths: ["**/Directory.Packages.props","**/package.json","**/Cargo.toml","**/*.csproj","**/Dockerfile*","**/vendor/**","**/pyproject.toml","**/requirements*.txt"]
path_tasks: ["implement"]
---
# Dependencies — none if possible, licence first (MANDATORY)

Prefer no dependency: code in the repository or the standard library comes first. A project that an architecture test holds at zero package references stays at zero.

## Licence first

Before you add or bump anything in any ecosystem (NuGet, npm, Cargo, a container image, a vendored file), find its licence and record it next to the pin. A licence error blocks shipping.

## Publisher and freshness

Look it up on the registry; do not guess.

| Publisher | Last release | Action |
|---|---|---|
| Company or foundation that commits to maintenance | within 12 months | Add it |
| Same | older than 12 months | Ask the operator first: name, last release date, why it is still right |
| A private person or small personal project (also an organisation with one personal maintainer) | any | Always ask first: what it is for, why existing code does not cover it, last release, author |

## Monthly bump

Once a month, bump all dependencies together to the latest stable version (never a preview) and run the suite. If a transitive constraint forces an older pin, add a comment that names the package and when to check again.
