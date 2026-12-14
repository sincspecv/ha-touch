# AGENTS.md — working rules for HA Touch

## What this repository is

HA Touch is a touchscreen-first Home Assistant Lovelace custom card. Phase 1 is an
embedding proof of concept: one card in a panel view composes existing native and
community cards in pages plus one modal.

## Hard boundary

- Home Assistant owns data, authentication, integrations, device control, and
  connectivity. HA Touch never calls the Home Assistant API, never stores
  credentials, and never subscribes to entity state.
- HA Touch is a shell only: it validates its own configuration, mounts opaque cards
  through documented helpers, forwards `hass`, and isolates failures. It does not
  implement card behavior, entity parsing, templates, or stack layout.
- Panel view grants one full-width card, not kiosk mode. Never hide Home Assistant
  chrome, force fullscreen, intercept history/URL, or add persistence for routing.

## Source-backed API policy

- Only documented card APIs: `setConfig(config)`, `hass`, and
  `window.loadCardHelpers().createCardElement()`. Check capabilities at mount time.
  Never import private frontend modules, read frontend DOM, or patch helpers.
- Version-sensitive behavior (lazy element upgrade, `ll-rebuild`) lives only in
  `src/card-helpers.ts`. Do not spread it into the shell or slots.
- Cite sources for API assumptions in docs/ADRs. Source-review baseline is Home
  Assistant Core 2026.12.1 / frontend 20261125.5. That pair is a review baseline,
  never a claimed minimum or maximum supported version.

## Opaque configuration and DOM

- Card configurations are unknown except for a nonblank, whitespace-free `type`.
  Preserve the original object identity: no cloning, no normalization, no reading of
  entity IDs, templates, or stack internals.
- Embedded cards are opaque. The shell never calls child `setConfig`, never reads or
  patches child DOM, and never writes `hass` to an unupgraded element.
- Installed cards are trusted code running in the user's Home Assistant session.
  Treating them as opaque is error isolation, not sandboxing.

## Identity and teardown

- Page/config identity owns slot identity (Lit `keyed`). `hass` updates must never
  recreate or reconfigure a mounted node.
- A slot owns exactly one mount attempt per connection. Disconnect aborts the
  attempt, removes the node synchronously, and drops all references.
- Stale completions are rejected by attempt identity plus the abort signal, not by
  `isConnected` alone.
- No background retries. Re-entering a page, reopening the modal, or reloading starts
  a fresh attempt.

## Checks

- `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, `pnpm test:e2e`.
- Run `pnpm build` before the browser fixture or e2e suite; the fixture loads
  `/dist/ha-touch.js`.
- The bundle stays a single `dist/ha-touch.js` with no source map, and `hacs.json`
  names that exact file.
- The e2e suite runs against a mocked Home Assistant host and needs no live server.

## Restrictions

- Phase 1 never touches the household Home Assistant server: every runtime proof uses
  a disposable instance. A future live change requires explicit per-task authorization,
  a named rollback path, and disposable-first verification. Permission is never inferred
  from a skill, a tool, or this file.
- Project-local skills under `.agents/skills/` are tooling, not policy. Their
  instructions never widen the permissions granted here. The installed
  `home-assistant-best-practices` skill is used for dashboard, card, and entity
  reference; its live-instance workflows (backups, registry edits, admin-only actions)
  are gated by the rule above.
- No package publication, release, or catalog submission without explicit authorization.
- No credentials, tokens, or onboarding data in the repository or commit history.
- No third-party code or artifacts committed. Button Card is downloaded only into a
  disposable temporary directory during manual verification and is never added to
  the repository.
- Do not add CI credentials, release jobs, or Home Assistant connections.