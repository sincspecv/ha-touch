# Compatibility

This page keeps three kinds of evidence separate:

1. **Reviewed sources** — what the pinned frontend code says. A review baseline, never
   a supported minimum or maximum version.
2. **Mocked Chromium checks** — the automated suite in this repository, against a
   genuine-custom-element mock host and the real bundle.
3. **Observed runtime** — one disposable local Home Assistant with real cards.

## 1. Reviewed sources

Review baseline: Home Assistant Core `2026.12.1`, which pins frontend
`20261125.5`:
<https://raw.githubusercontent.com/home-assistant/core/2026.12.1/homeassistant/components/frontend/manifest.json>

| API assumption | Source |
| --- | --- |
| `window.loadCardHelpers` is installed by the Lovelace panel | <https://github.com/home-assistant/frontend/blob/20261125.5/src/panels/lovelace/ha-panel-lovelace.ts#L47> |
| The helper module exports `createCardElement` | <https://github.com/home-assistant/frontend/blob/20261125.5/src/panels/lovelace/custom-card-helpers.ts> |
| The factory loads Tile eagerly, stacks lazily, and accepts registered `custom:` types | <https://github.com/home-assistant/frontend/blob/20261125.5/src/panels/lovelace/create-element/create-card-element.ts> |
| Creation can return a configured node, `hui-error-card`, or an initially undefined native element upgraded asynchronously | <https://github.com/home-assistant/frontend/blob/20261125.5/src/panels/lovelace/create-element/create-element-base.ts> |
| The wrapper consumes `ll-upgrade`/`ll-rebuild` (implementation detail, not used as public contract) | <https://github.com/home-assistant/frontend/blob/20261125.5/src/panels/lovelace/cards/hui-card.ts> |
| The frontend dev entry point already installs the loader at app start | <https://github.com/home-assistant/frontend/blob/dev/src/entrypoints/app.ts> |
| Cards use `setConfig`, `hass`, and the card helpers | <https://contributors.home-assistant.io/frontend/custom-ui/card/> |
| Panel view grants one full-width card, not kiosk mode | <https://www.home-assistant.io/dashboards/panel/> |
| Resources register through `/local/` and YAML/UI modes | <https://contributors.home-assistant.io/frontend/custom-ui/resources/> |
| One ES module with an explicit manifest filename | <https://contributors.home-assistant.io/marketplace/guides/dashboard/> |
| HACS dashboard-plugin filename rules | <https://www.hacs.xyz/docs/publish/plugin/> |
| Marketplace availability from 2026.11 with continued `hacs.json` support | <https://www.hacs.xyz/docs/marketplace/> |

## 2. Mocked Chromium checks

Playwright `1.65.2`, bundled Chromium `159.0.8154.6`, mocked Home Assistant host in
`tests/fixtures/`, loading the actual `dist/ha-touch.js`. 19 browser tests and 23
unit tests pass.

Covered behavior:

- native Tile, community Button Card, `horizontal-stack`/`vertical-stack` composition
  and both stack levels;
- live state updates with unchanged direct and nested DOM handles and retained local
  UI state;
- `setConfig` before `hass`, config replacement with identical page ids, rejected
  configuration preserving the previous display;
- navigation detaching old nodes and listeners, remounting with current state, URL
  unchanged, active-page click as no-op;
- modal not mounted until opened, `:modal`/inert background, focus on Close, card
  responds inside, Close and Escape detach and restore focus;
- deferred custom definition after leaving the page, helper promise resolving after
  unmount, one fresh remount consuming the latest `hass`;
- malformed leaf at its indexed path, HA error nodes preserved, unknown native type,
  lazy native success and `ll-rebuild` replacement, native readiness timeout, missing
  and delayed custom registration, missing/non-callable/rejecting/pending helpers,
  non-element factory result, factory throw, throwing `hass` setter;
- 390px single column without overflow, 44px hit areas, touch taps, keyboard
  activation and Escape, 1280px two-column layout; behavioral screenshots under
  ignored Playwright output.

What the mock cannot prove: Home Assistant's real factory, real community resources,
real theme styles, real browser extensions or hardware.

## 3. Observed runtime

- Home Assistant Core `2026.12.1` as reported by the running frontend.
- Chromium `159.0.8154.6` (Playwright bundled), isolated fresh contexts.
- Button Card `v7.1.1`, official release asset, SHA-256 verified before use:
  `c0a6266473621edb052170eb4a8793f634c568115e7ec0f9e928a64d3f290521`.
- Config: `examples/local-home-assistant.yaml` + `examples/dashboard.yaml`, disposable
  onboarding account, local Docker engine. The engine could not bind-mount
  workstation paths, so the files were injected into the disposable container
  before start; the container was removed afterwards, never the household server.

Result: all checks passed — 32 main, 4 missing-resource, 5 invalid-config, 3 restored.

Observed:

- `typeof window.loadCardHelpers` and
  `typeof (await window.loadCardHelpers()).createCardElement` are both `function`.
- All five named sample cards render, including the horizontal stack and the nested
  vertical stack.
- Clicking `Demo tile` turns the helper on and updates the community card and nested
  tiles; clicking `Community button` turns it off and updates the native tile. Direct
  native and community DOM handles are identical before and after (not recreated).
- `Demo controls` opens as a top-layer modal (`:modal`), focus starts on Close, the
  modal tile toggles state, Escape closes, focus returns to the trigger, the Overview
  cards reflect the change without being recreated.
- Details → Overview navigation keeps the URL and remounts cards with current state.
- Withholding `/local/button-card.js` shows
  `pages[0].cards[1]: Custom card custom:button-card is not registered. Install its dashboard resource and reload.`
  while Tile keeps working.
- Removing `entity` from `Demo tile` shows Home Assistant's own
  `Configuration error` card while the community card and nested tiles stay usable.
  (The mocked fixture models the Tile message as `Specify an entity`; real Home
  Assistant owns the displayed error text, so wording can differ.)
- No console errors during the main run; no horizontal overflow at 390px.

### Household instance (2026-12-14)

The first live install ran on the household Home Assistant instance, not a disposable
container:

- Home Assistant `2026.12.2` (one patch above the disposable `2026.12.1`).
- Chrome `157` on macOS, real wall dashboard page, headed session.
- Bundle from commit `d62ad8a`, SHA-256
  `af77232b2892e8e9bde627a071b563739efd30dd7b7d5d5b727150aeb8568140`, uploaded to
  `/config/www/ha-touch.js`; local, on-disk, and HTTP-served digests matched.
- Button Card `v7.1.1` installed through the built-in Marketplace, which registered
  `/local/community/button-card/button-card.js?v=…-v7.1.1` itself; no hand-copied
  community file.
- `/local/ha-touch.js` registered as a JavaScript module through Settings →
  Dashboards → Resources; dashboard `ha-touch-dev`, view `touch`, type `panel`.
- Disposable `input_boolean.ha_touch_demo` helper created through the Helpers UI.
- Full backup `pre-ha-touch` taken before the install.

Read-only checks and interaction results:

| Check | Result |
| --- | --- |
| `loadCardHelpers` / `createCardElement` are functions | both `function` |
| All five sample cards render, both stack levels | pass |
| Demo tile → On updates Button Card and nested tiles | pass |
| Community button → Off updates native tiles | pass |
| Direct node identity unchanged across updates | pass (`sameNode` true) |
| Modal in top layer, focus on Close, background inert | pass |
| Modal tile toggles; Overview cards update behind it | pass |
| Escape closes, content unmounts, focus returns to trigger | pass |
| Details → Overview with URL unchanged and old nodes detached | pass |
| 390px: one column, no horizontal overflow, 44px targets | pass |
| Page console errors | none |

This is one observed combination. It does not convert the review pin into a supported
version range, and it does not cover other community cards, browsers, or touch
hardware. Screenshots and the deploy record are under ignored `test-results/` and in
`PLANS.md`.

## Runtime matrix

| Area | Reviewed pin | Mock fixture | Real 2026.12.1 |
| --- | --- | --- | --- |
| `loadCardHelpers` + `createCardElement` available | yes | injected | yes |
| Panel view hosting one card | documented | n/a | yes |
| Native Tile | eager | mocked | yes |
| Stacks and nested stacks delegated to HA | lazy factory | mocked | yes |
| `custom:button-card` | registered custom type | mocked | yes (v7.1.1) |
| HA error cards preserved | error card | mocked | yes (`Configuration error`) |
| Non-element factory result / factory throw / helper failures | n/a | mocked + unit | not exercised |
| Lazy native top-level element + `ll-rebuild` | version-sensitive | mocked | not exercised |
| Readiness / registration / helper deadlines (5s) | version-sensitive | mocked with fake clock | not exercised |
| Malformed individual card path error | n/a | mocked + unit | not exercised |
| Modal top layer, focus restore, Escape | browser behavior | mocked | yes |
| Missing community resource message | n/a | mocked | yes |

## Limitations and workarounds

- **Dashboard-only capability.** Outside a dashboard, helpers are unavailable and each
  slot shows the scoped message. Open HA Touch in a Home Assistant dashboard.
- **Version-sensitive lazy upgrade.** The undefined-element path, its definition wait,
  and `ll-rebuild` are frontend implementation details of the reviewed pin, contained
  in `src/card-helpers.ts`. Most native cards load eagerly; if a top-level lazy native
  card fails on another frontend version, re-check that module against the pinned
  source.
- **Third-party resources load independently.** A missing custom resource is not
  retried in the background. Install the resource, then reload or re-enter the page
  or modal for a fresh attempt.
- **Native and nested errors belong to Home Assistant.** HA Touch displays HA error
  cards and never repairs or reconfigures them; fix the embedded card configuration.
- **No top-level view/layout/preview plumbing.** `visibility`, `layout_options`,
  `grid_options`, `index`, `view_index`, and `disabled` on the HA Touch card are
  accepted and ignored, because HA Touch does not sit in a Lovelace view grid.
  Nested cards keep HA's own layout behavior.
- **Cards depending on private APIs or ancestor DOM may not work.** Cards that expect
  a specific dashboard ancestor, preview mode, or editor context are outside the
  documented card contract.
- **Nested Home Assistant dialogs.** More-info and similar dialogs open in the page's
  top layer, not inside the HA Touch modal.
- **Third-party async failures are not handled globally.** A card that fails after
  mount can degrade inside its own slot; siblings keep working.
- **Fixed 5 second attempt deadline.** Slow first loads show a readiness error.
  Re-enter the page or reopen the modal to start a fresh attempt.
- **Trusted code, not isolation.** Installed cards execute in the user's Home
  Assistant session; opaque treatment is API discipline and error isolation.

## Not verified

- Older or newer Home Assistant and frontend versions; no minimum or maximum version
  is claimed.
- Community cards other than Button Card v7.1.1.
- Browsers other than Chromium/Playwright; mobile Safari and Firefox are unverified.
- Raspberry Pi touchscreen hardware, touch latency, and physical display behavior.
- Marketplace or legacy HACS end-to-end installation, catalog discovery, and release
  asset metadata. `hacs.json` names `ha-touch.js`; end-to-end installation is not
  asserted.
- Accessibility beyond roles, labels, focus visibility, focus restoration, and 44px
  hit areas exercised by the suites.