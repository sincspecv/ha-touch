# Roadmap

## Phase 0 — foundation (complete)

Gate: a repository with instructions, documentation, accepted decisions, a
reproducible toolchain, a single-file bundle, and CI that runs typecheck, lint, unit
tests, build, and browser tests without any Home Assistant connection.

Evidence: `AGENTS.md`, `PLANS.md`, `docs/`, `package.json`, `pnpm-lock.yaml`,
`dist/ha-touch.js`, `.github/workflows/ci.yml`.

## Phase 1 — embedding proof of concept (this milestone)

Gate: one card in a panel view composes native, community, and nested cards in pages
and one modal; live `hass` reaches mounted cards without recreating them; page and
modal lifecycle detach cleanly; configuration and availability failures stay scoped.

Out of scope: live deployment, public release, Marketplace submission, household
server changes.

## Later (not designed or scheduled here)

Only direction, no commitments:

- A family calendar surface built by composing existing calendar cards.
- A household control center that groups existing controls by room.
- Additional shell ergonomics (for example richer modal composition) once Phase 1
  compatibility evidence exists.

These stay shells over Home Assistant-owned cards. No backend, no duplicated device
control, no kiosk mode.