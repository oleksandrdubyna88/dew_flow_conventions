---
id: "csharp.nuget-packages"
load: "conditional"
tasks: ["dependencies"]
depends: ["common.dependencies"]
paths: ["**/*.csproj","**/Directory.Packages.props","**/Directory.Build.props","**/NuGet.Config"]
---
# NuGet packages — the C# specifics (MANDATORY)

The general policy is [../common/dependencies.md](../common/dependencies.md).

- Central package management: versions live in `Directory.Packages.props`; a `.csproj` has `<PackageReference Include="..." />` with no version.
- FluentAssertions stays at 7.2.2, the last Apache-2.0 release (8.x is non-commercial only). Do not bump it and do not let a tool bump it; keep the comment beside the pin.
- Aspire SDK and Hosting packages move together, at one version. A split version starts a second dashboard on a random port. Comment the Aspire decision beside its pin, like the FluentAssertions one.
- Stable .NET 10 packages only. `dotnet list package --outdated` finds the bumps.
