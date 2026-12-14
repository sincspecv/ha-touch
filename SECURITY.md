# Security policy

## Supported versions

Phase 1 is an embedding proof of concept. Security fixes target the latest `0.1.x`
state of `main`; older commits are not maintained.

## Reporting a vulnerability

Use GitHub private vulnerability reporting on this repository
(**Security → Report a vulnerability**). Do not open a public issue for a suspected
vulnerability.

Please include:

- the affected commit or version,
- the Home Assistant version, browser, and dashboard configuration needed to
  reproduce,
- impact and, where possible, a minimal reproduction.

Reports are handled on a best-effort basis with coordinated disclosure. No bounty is
offered.

## Scope

In scope: HA Touch shell code in this repository (`src/`), its build, and its
packaging (`hacs.json`, workflow files).

Out of scope:

- Home Assistant itself and its frontend — report those to the Home Assistant
  project.
- Third-party cards composed by HA Touch (for example Button Card) — report those to
  their maintainers. HA Touch runs them as trusted code in the user's Home Assistant
  session; it does not sandbox them.
- Findings that require the attacker to already control the Home Assistant instance,
  the user's browser, or the dashboard configuration.

## Security posture

- HA Touch never stores credentials, calls the Home Assistant API, or subscribes to
  entity state; Home Assistant remains the data and authentication owner.
- Server-side: `main` requires a pull request and passing `verify` checks, blocks
  deletion and force-pushes, with repository admins able to bypass review
  requirements; `v*` tags are immutable. Secret scanning, push protection, Dependabot
  alerts and security updates, CodeQL, and private vulnerability reporting are
  enabled. See `PLANS.md` and `docs/compatibility.md`.