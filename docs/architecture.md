# Architecture

## Shape

HA Touch is one Lovelace custom card. A panel view guarantees it one full-width
card; it does not grant kiosk mode, viewport ownership, or permission to hide Home
Assistant chrome. HA Touch renders a shell inside its own shadow root and never
touches ancestor DOM.

```mermaid
flowchart TD
  HA[Home Assistant] -->|setConfig| Shell[ha-touch shell]
  HA -->|hass property| Shell
  Shell --> Pages[Active page only]
  Shell --> Modal[Modal, only while open]
  Pages --> Slot[ha-touch-card-slot]
  Modal --> Slot
  Slot -->|createEmbeddedCard| Helpers[window.loadCardHelpers]
  Helpers -->|createCardElement| Card[Opaque native or community card]
  Slot -->|hass only, after mount| Card
```

## Configuration boundary

`src/config.ts` validates the shell with Zod 4. `setConfig` throws synchronously on a
root failure, which is the documented card configuration error contract, and leaves
the previous display untouched.

Card slots stay `unknown` until their own mount. `parseCardConfig` only checks that
the value is a non-array object with a nonblank, whitespace-free `type`; it returns
the original object. Entity ids, templates, stack internals, false/zero options, and
nested references are preserved and never interpreted.

## Card boundary

`src/card-helpers.ts` is the only module that knows Home Assistant's card factory.
It:

- reads `window.loadCardHelpers` at mount time and verifies `createCardElement`;
- pre-waits for a missing `custom:` registration so the known placeholder is never
  created for a missing top-level resource;
- calls only `helpers.createCardElement(config)` with the original object;
- accepts an already configured node, including Home Assistant's own error card;
- for an element returned without `setConfig`, waits for its definition, lets Home
  Assistant's own `whenDefined` handler upgrade and configure it, and uses a direct
  `ll-rebuild` during that wait to re-run the factory exactly once so Home Assistant
  can return its own configured error card;
- applies one 5 second deadline per attempt and honors the caller's abort signal.

Nothing else in the shell depends on private frontend modules, DOM discovery, or a
helper shim.

## Slot lifecycle

`src/card-slot.ts` owns exactly one attempt per connection:

1. First connection with a `hass`: parse the config, create one `AbortController`,
   start one attempt, show `Loading card…`.
2. On success, assign the latest original `hass` and only then append the node. A
   synchronous `hass` setter failure becomes a scoped `Could not update <type>`
   error and removes only that node.
3. Later updates only forward `hass`; they never recreate or reconfigure the node.
4. Disconnect aborts the attempt, clears references, and removes the child
   synchronously. Stale completions are rejected by attempt identity plus the abort
   signal, not by `isConnected` alone.
5. Reconnect starts a fresh attempt. There are no background retries.

The shell, not the slot, owns slot identity: `keyed(page, …)` remounts the subtree
when the page identity or configuration changes and never renders hidden pages.

## Shell lifecycle

`src/ha-touch.ts` validates in `setConfig`, then closes any open modal, resets to the
first page, and invalidates old slots — including a valid replacement with identical
page ids. Active page index is local state; the active page id is exposed as
`data-page-id` for tests. Nothing is written to the URL, hash, or history.

`hass` is a property-only update. It flows to visible page slots and, while open, the
modal slot.

The shell header shows the active page title as the single `h1`; the shell `title` is
the brand (rail monogram), not a second heading. The configured modal opens from a
nav action labelled with the modal title, alongside the page buttons. Navigation is resolved from the card's
own width: a rail at 960px and wider, tabs below, unless `navigation` forces one.
`appearance` selects a palette (`dark` default, `light`, or `auto` following the system
scheme) through CSS custom properties, so cards stay opaque and keep their own styles.

The modal is one persistent native `<dialog>` in the shadow root. Only opening it
mounts a slot; closing it unmounts the slot and returns focus to the connected
trigger. Escape and the inert background are the browser's native behavior; queued
close events after a reopen are ignored, and reconfiguration or disconnection closes
and resets the dialog.

## Error model

- Root configuration error: synchronous throw from `setConfig`; the previous valid
  display survives.
- Malformed slot: inline `<configPath>: Expected a card object with a nonblank
  type.` with `role="alert"`; siblings are unaffected.
- Availability error: inline `<configPath>: <message>` for missing helpers, missing
  or invalid custom registration, factory failures, non-element results, and
  readiness timeouts.
- Home Assistant error cards (including `Specify an entity`) pass through unchanged
  and stay visible.
- Third-party asynchronous exceptions are not handled globally.

## Non-goals in Phase 1

No card editor, entity parsing, templating, state subscriptions, kiosk system,
drawers, URL routing, persistence, backend, or HA API client. Nested stacks and
their layout stay owned by Home Assistant.

## Trust boundary

Embedded cards are trusted code running in the user's Home Assistant session.
Opaque treatment is error isolation and API discipline, not sandboxing.