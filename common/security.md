---
id: "common.security"
load: "always"
---
# Security

## Before every commit

- [ ] No hardcoded secrets (API keys, passwords, tokens, connection strings).
- [ ] All user input validated.
- [ ] Parameterised queries only (no SQL injection).
- [ ] HTML output sanitised (no XSS).
- [ ] Authentication and authorisation checked where the surface has any.
- [ ] Error messages leak no sensitive data.

## Secrets

Never in source code: use environment variables, `dotnet user-secrets` or a secret manager. Check at startup
that the required secrets are present. Rotate any secret that may have been exposed.

## External processes

Start a process as exe + argv, never as a shell string, always with a timeout, and on timeout or cancellation the launcher kills the whole
process tree (`Process.Kill(entireProcessTree: true)`) before the launcher returns. Every caller goes through one
shared launcher type, so escaping and the kill path exist once ([reliability.md](reliability.md)).

## Protective measures

A measure goes on the single road in and is proven to cover every site; a control the receiver decides is only a
request until you have seen its effect — [one-road-in.md](one-road-in.md).

## When you find a security issue

1. Stop.
2. Review the whole affected surface.
3. Fix critical issues before anything else.
4. Rotate exposed secrets.
5. Sweep for the same pattern mechanically ([one-road-in.md](one-road-in.md)) and say which method you used.
