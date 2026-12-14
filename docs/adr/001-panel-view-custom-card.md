# 001 — Ship HA Touch as a Lovelace custom card in a panel view

- Status: accepted
- Date: 2026-12-10
- Deciders: HA Touch contributors
- Source-review baseline: Home Assistant Core 2026.12.1, frontend 20261125.5
  (baseline for review, not a supported minimum)

## Context and problem statement

The touch surface must compose existing native and community cards, forward live
Home Assistant state, and stay inside the user's authenticated Home Assistant
session. It must also remain installable like an ordinary dashboard resource. Which
integration form should carry the shell?

## Decision drivers

- Home Assistant owns data, authentication, integrations, device control, and
  connectivity.
- Cards must remain the real Home Assistant/community implementations, not copies.
- Installation must need only a dashboard resource (plus the community card in the
  sample), no server-side component.
- Touch layout needs one full-width area rather than a masonry column.
- No private API surface beyond the documented card contract.

## Considered options

1. **Lovelace custom card in a panel view (chosen).** A card receives `setConfig`
   and `hass` and can create other cards through the documented helper factory.
   A panel view guarantees the card the full content width.
2. **Separate backend/add-on plus frontend.** Would add a service to operate, its own
   auth/connectivity, and duplicate data ownership. Rejected for this milestone.
3. **Custom frontend panel registered as a page.** Replaces the view rather than
   composing one card, needs more frontend surface, and still cannot own Home
   Assistant data.
4. **Masonry or section view with a wide card.** Gives no reliable full-width
   guarantee and constrains nested layouts. Rejected.

## Decision outcome

Chosen: option 1. HA Touch ships as `custom:ha-touch`, intended for
`type: panel` views. It uses documented card APIs only and renders inside its own
shadow root.

Documented panel behavior: <https://www.home-assistant.io/dashboards/panel/> — one
full-width card, not kiosk mode or exclusive viewport control.

### Consequences

- Positive: minimal installation, real Home Assistant state and behavior, no
  backend, existing cards stay authoritative.
- Positive: installable through the same resource mechanism as any dashboard plugin;
  `hacs.json` can name one release asset.
- Negative: the card runs inside Home Assistant chrome and cannot be a kiosk system
  or hide frontend navigation.
- Negative: embedding fidelity depends on the frontend card factory contract, which
  is documented but version-sensitive in its lazy-registration details.
- Negative: installed cards are trusted code in the user's session; opaque treatment
  is error isolation, not sandboxing.

## Links

- Custom card contract: <https://contributors.home-assistant.io/frontend/custom-ui/card/>
- Panel view: <https://www.home-assistant.io/dashboards/panel/>
- Resource registration: <https://contributors.home-assistant.io/frontend/custom-ui/resources/>
- Marketplace dashboard packaging:
  <https://contributors.home-assistant.io/marketplace/guides/dashboard/>
- Runtime evidence for this decision lives in `docs/compatibility.md`, separately
  from the reviewed pin above.