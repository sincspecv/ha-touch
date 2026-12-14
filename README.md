# HA Touch

A touchscreen-first Home Assistant Lovelace card. Phase 1 is a working embedding
proof of concept: one card in a full-width panel view composes existing native and
community cards in pages plus one modal, forwards live state without recreating
those cards, and isolates configuration and availability errors.

Home Assistant stays the sole owner of data, authentication, integrations, device
control, and connectivity. HA Touch never calls the Home Assistant API, never
subscribes to entity state, and never reimplements a card.

## What Phase 1 proves

- Native cards (`tile`, `horizontal-stack`, `vertical-stack`), a community card
  (`custom:button-card`), and nested stacks all mount inside one shell.
- Live `hass` updates reach every mounted card without replacing its DOM node.
- Page navigation and modal open/close mount and detach cards deterministically.
- A broken individual card shows a scoped error; its siblings keep working.

See `AGENTS.md` for the engineering boundary and `PLANS.md` for the Phase 1
acceptance tracker.

## Prerequisites

- Node `>=24`; CI uses the version in `.node-version`.
- pnpm `12.23.0` (declared through `packageManager`).
- A Home Assistant dashboard (source review baseline: Home Assistant Core
  `2026.12.1`, frontend `20261125.5`). No minimum version is claimed.
- For the sample's community slot: the Button Card dashboard resource, installed
  through the built-in Marketplace (Home Assistant 2026.11+) or legacy HACS, or
  copied manually as described below.

## Commands

```sh
pnpm install --frozen-lockfile
pnpm dev        # Vite on http://127.0.0.1:4173 (fixture: /tests/fixtures/index.html)
pnpm typecheck
pnpm lint
pnpm test       # Vitest, tests/unit/**/*.test.ts
pnpm build      # writes only dist/ha-touch.js
pnpm test:e2e   # Playwright Chromium, mocked Home Assistant host
```

Run `pnpm build` before `pnpm dev` or `pnpm test:e2e`: the browser fixture loads the
actual `dist/ha-touch.js` bundle. No Home Assistant URL, token, or config is needed.

## Install in Home Assistant (manual)

1. Build, then copy only the bundle:
   ```sh
   pnpm install --frozen-lockfile
   pnpm build
   cp dist/ha-touch.js "<HA config>/www/ha-touch.js"
   ```
   Create `<HA config>/www` first if it does not exist.
2. Register the resource: **Settings → Dashboards → Resources → Add resource**,
   URL `/local/ha-touch.js`, type **JavaScript module**.
   With YAML-managed resources, use:
   ```yaml
   lovelace:
     resource_mode: yaml
     resources:
       - url: /local/ha-touch.js
         type: module
   ```
3. Refresh the browser. Restart Home Assistant only when `www` was just created.
   If the browser cached an older bundle, cache-bust the dashboard URL.
4. Install Button Card (real community integration in the sample): use the built-in
   Marketplace (2026.11+) or HACS, then verify its resource is loaded. Alternatively
   copy the pinned official asset into `www/button-card.js` and add
   `/local/button-card.js` as a JavaScript module:
   ```sh
   curl -fL https://github.com/custom-cards/button-card/releases/download/v7.1.1/button-card.js \
     -o "<HA config>/www/button-card.js"
   printf '%s  %s\n' c0a6266473621edb052170eb4a8793f634c568115e7ec0f9e928a64d3f290521 \
     "<HA config>/www/button-card.js" | shasum -a 256 -c -
   ```
5. Create a test Toggle helper with the exact sample entity id
   `input_boolean.ha_touch_demo`, or replace every sample entity id with an
   expendable helper.
6. Paste `examples/dashboard.yaml` as raw dashboard YAML into a dedicated
   dashboard, or point a YAML-mode dashboard at that file.

The sample only references `input_boolean.ha_touch_demo`; no household entities or
private URLs. These are the general steps; the gated, verifiable procedure for the real
instance — preflight, digest check, resource registration, panel view, checks, rollout
rollback — is `docs/install-household.md`, and executing it needs explicit go-ahead.

## Disposable local Home Assistant check

Standalone config: `examples/local-home-assistant.yaml` (frontend, one demo helper,
YAML resources, one YAML dashboard). Stage it in a temporary directory, verify the
community asset digest, and run the pinned container on a loopback port:

```sh
HA_TOUCH_CONFIG="$(mktemp -d)"
mkdir -p "$HA_TOUCH_CONFIG/www"
cp examples/local-home-assistant.yaml "$HA_TOUCH_CONFIG/configuration.yaml"
cp examples/dashboard.yaml "$HA_TOUCH_CONFIG/dashboard.yaml"
cp dist/ha-touch.js "$HA_TOUCH_CONFIG/www/"
curl -fL https://github.com/custom-cards/button-card/releases/download/v7.1.1/button-card.js \
  -o "$HA_TOUCH_CONFIG/www/button-card.js"
printf '%s  %s\n' c0a6266473621edb052170eb4a8793f634c568115e7ec0f9e928a64d3f290521 \
  "$HA_TOUCH_CONFIG/www/button-card.js" | shasum -a 256 -c -
HA_TOUCH_CONTAINER="$(docker run --rm -d -p 127.0.0.1::8123 \
  --mount "type=bind,source=$HA_TOUCH_CONFIG,target=/config" \
  ghcr.io/home-assistant/home-assistant:2026.12.1)"
docker port "$HA_TOUCH_CONTAINER" 8123/tcp
```

Proceed only when the digest matches. Use a local Docker engine only — never the
household server. If Docker cannot share the system temp directory, stage under
`$HOME` outside the repository. Finish onboarding with a disposable local account,
open `/ha-touch-demo/touch`, then:

- `typeof window.loadCardHelpers` and
  `typeof (await window.loadCardHelpers()).createCardElement` both return
  `function`.
- All named sample cards appear, including both nested stack levels.
- `Demo tile` turns the helper on; `Community button` and the nested tiles update.
  `Community button` turns it off; the native tile updates.
- Direct native and community card DOM handles stay identical before and after.
- `Demo controls` opens as a modal, `Modal tile` toggles, Escape closes, the
  Overview cards remain updated, focus returns, and Details → Overview works.
- Withholding only `/local/button-card.js` shows the inline install/reload message
  while Tile still works.
- Removing `entity` from `Demo tile` in the disposable dashboard copy shows Home
  Assistant's error card while the community and nested cards remain usable.

Stop only that container (`docker stop "$HA_TOUCH_CONTAINER"`) and delete only its
temporary config and browser context. Never commit onboarding credentials.

## Packaging

`hacs.json` names the single release asset `ha-touch.js` (`{"name": "HA Touch",
"filename": "ha-touch.js"}`). A future authorized public release attaches exactly
`dist/ha-touch.js` and needs GitHub metadata and catalog checks; this milestone
does not assert end-to-end Marketplace installation.

## Documentation

- `docs/architecture.md` — panel, opaque card boundary, state and lifecycle flow.
- `docs/configuration.md` — the exact configuration contract.
- `docs/install-household.md` — gated household-server runbook: preflight, digest,
  resource, panel view, verification, targeted rollback.
- `examples/ha_touch_theme.yaml` — view-scoped warm-dark HA theme for native cards.
- `docs/compatibility.md` — reviewed sources, test matrix, limitations.
- `docs/roadmap.md` — Phase 0/1 gates and later family goals.
- `docs/adr/` — accepted architecture decisions.

## Status

Phase 1 only. No live deployment, publication, or release is part of this
milestone. Licensed under MIT (`LICENSE`).