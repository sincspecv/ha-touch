# 002 — Create embedded cards through `loadCardHelpers().createCardElement()`

- Status: accepted
- Date: 2026-12-10
- Deciders: HA Touch contributors
- Source-review baseline: Home Assistant Core 2026.12.1, frontend 20261125.5
  (baseline for review, not a supported minimum)

## Context and problem statement

The shell must mount arbitrary native and community cards, including stacks that own
their children, and must preserve Home Assistant's own error cards. How should one
card element be created without duplicating the frontend factory?

## Decision drivers

- Only documented APIs: `setConfig`, `hass`, and the card helpers.
- Native cards must be created exactly as Home Assistant creates them, including
  lazy-loaded implementations and registered `custom:` types.
- Home Assistant error cards must stay visible instead of being replaced.
- Version-sensitive behavior must be contained in one module.
- Tests must be able to substitute a mock host without touching the shell.

## Considered options

1. **`window.loadCardHelpers().createCardElement(config)` (chosen).** Documented
   helper factory; the Lovelace panel installs the loader and the module exports the
   factory. Returns configured nodes and Home Assistant error cards.
2. **Import private frontend modules directly.** Not public, breaks with frontend
   internals and bundling. Rejected.
3. **DOM discovery / reusing an existing card instance.** No configured factory for a
   new config, and it reaches into foreign DOM. Rejected.
4. **Own helper shim mapping card types to tag names.** Duplicates the factory,
   mishandles lazy native cards and unknown types, and would replace Home Assistant
   error cards. Rejected.

## Decision outcome

Chosen: option 1, isolated in `src/card-helpers.ts`.

Reviewed pinned sources:

- Panel installs the loader:
  <https://github.com/home-assistant/frontend/blob/20261125.5/src/panels/lovelace/ha-panel-lovelace.ts#L47>
- Helper module exports the factory:
  <https://github.com/home-assistant/frontend/blob/20261125.5/src/panels/lovelace/custom-card-helpers.ts>
- Factory (Tile eager, stacks lazy, registered `custom:` types):
  <https://github.com/home-assistant/frontend/blob/20261125.5/src/panels/lovelace/create-element/create-card-element.ts>
- Creation base (configured node, error card, or initially undefined element
  upgraded asynchronously):
  <https://github.com/home-assistant/frontend/blob/20261125.5/src/panels/lovelace/create-element/create-element-base.ts>
- Wrapper consuming `ll-upgrade`/`ll-rebuild` (implementation detail, not used as a
  public contract):
  <https://github.com/home-assistant/frontend/blob/20261125.5/src/panels/lovelace/cards/hui-card.ts>
- Frontend dev entry moving loader registration to the app entry point:
  <https://github.com/home-assistant/frontend/blob/dev/src/entrypoints/app.ts>

The loader is read at mount time, never at module import, and `createCardElement` is
verified as callable before use. For a returned element without `setConfig`, the
adapter waits for its definition, lets Home Assistant's own handler upgrade and
configure it, and uses a direct `ll-rebuild` during that wait to re-run the factory
once. No private `ll-upgrade` readiness signal is used, and no private module is
imported.

### Consequences

- Positive: native stacks and community cards stay authoritative and keep their own
  wrappers, children, and cleanup.
- Positive: Home Assistant error cards such as `Specify an entity` remain visible.
- Positive: a mock host can provide the same documented
  `window.loadCardHelpers()` contract in tests.
- Negative: the shell depends on a browser-installed global; outside a Home
  Assistant dashboard it reports a scoped availability error.
- Negative: the lazy-upgrade path is version-sensitive. It is confined to one module
  and treated as an implementation detail in `docs/compatibility.md`, with no
  minimum-version claim.

## Links

- Custom card contract: <https://contributors.home-assistant.io/frontend/custom-ui/card/>
- Compatibility notes and runtime evidence: `docs/compatibility.md`
- Architecture and lifecycle: `docs/architecture.md`