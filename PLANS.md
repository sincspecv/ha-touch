# PLANS.md — HA Touch Phase 1 tracker

Phase 1 (embedding proof of concept) is complete. Every item below was verified
before being marked done. No live deployment, publication, release, or credential is
part of this milestone.

## Phase 0 — foundation

| Item | Status | Evidence |
| --- | --- | --- |
| Local git repository, no remote | done | `git init -b main`; no remote configured |
| `AGENTS.md`, `PLANS.md` | done | boundary, source-backed API policy, identity/teardown rules |
| README, architecture, roadmap, configuration, compatibility docs | done | `README.md`, `docs/` |
| Accepted ADRs 001 (panel view card) and 002 (documented helpers) | done | `docs/adr/001-panel-view-custom-card.md`, `docs/adr/002-use-lovelace-card-helpers.md` |
| MIT LICENSE | done | `LICENSE` |
| Manifest, lockfile, Node pin, tsconfig, ESLint, Vite, Vitest, Playwright | done | `package.json` (all 11 direct dependencies pinned exactly, lockfile specifiers match), `pnpm-lock.yaml`, `.node-version`, `tsconfig.json`, `eslint.config.js`, `vite.config.ts`, `vitest.config.ts`, `playwright.config.ts` |
| `hacs.json` names `ha-touch.js` | done | `pnpm` bundle assertion + `node -e` manifest check pass |
| CI: typecheck, lint, unit, build, Chromium, e2e, artifact | done | `.github/workflows/ci.yml` |
| Single-file bundle `dist/ha-touch.js` | done | build emits exactly one file (141.89 kB, no source map) |

## Phase 1 — nine behaviors

| # | Behavior | Status | Evidence |
| --- | --- | --- | --- |
| 1 | One card in a panel view composes native, community, and nested-stack cards in configured order | done | e2e “composes native, community, and nested cards…”; real HA: 4 tiles + Button Card, both stack levels |
| 2 | Live `hass` forwarding updates cards without recreating direct or nested nodes | done | e2e node-identity + retained marker assertions; real HA handle identity and state propagation both directions |
| 3 | Config replacement remounts slots; invalid shell config leaves the previous valid display intact | done | e2e replacement/rejection cases; 23 unit config tests; real HA reloaded configs |
| 4 | Page navigation mounts only the active page and detaches previous nodes and listeners | done | e2e navigation + subscription counters; real HA Details → Overview with unchanged URL |
| 5 | Modal mounts only on open, focuses Close, inerts the background, unmounts on Close/Escape, restores focus | done | e2e modal cases; real HA `:modal`, focus path, Escape, background state |
| 6 | Malformed individual cards fail inline at their indexed path without affecting siblings | done | e2e malformed/error-card cases; unit path diagnostics |
| 7 | Availability failures are scoped to one slot | done | e2e failure matrix with fake clock; real HA missing `/local/button-card.js` message with Tile still working |
| 8 | Teardown is race-free: aborted attempts never insert stale nodes or hold references | done | e2e deferred-definition and post-unmount helper resolution cases |
| 9 | Native and community cards own their behavior; HA Touch does not parse or reconfigure them | done | e2e HA error-card passthrough; real HA `Configuration error` card from HA itself; `src/` has no entity/state parsing |

## Automated acceptance

| Check | Result |
| --- | --- |
| `pnpm install --frozen-lockfile` | pass |
| `pnpm typecheck` (`tsc --noEmit`) | pass |
| `pnpm lint` (`eslint . --max-warnings 0`) | pass |
| `pnpm test` | 23/23 unit tests pass |
| `pnpm build` | pass |
| `dist/ha-touch.js` is non-empty and the only file in `dist` | pass |
| `hacs.json` filename is `ha-touch.js` | pass |
| `pnpm test:e2e` | 19/19 browser tests pass (Chromium 159.0.8154.6) |

## Disposable local Home Assistant evidence

Pinned image `ghcr.io/home-assistant/home-assistant:2026.12.1`; frontend reported
version 2026.12.1; Button Card `v7.1.1` release asset with matching SHA-256
`c0a6266…d3f290521`; isolated Chromium contexts; disposable onboarding account.

| Check set | Result |
| --- | --- |
| Main dashboard behavior (helpers, cards, stacks, live state, identity, modal, focus, navigation, overflow) | 32/32 checks pass |
| Missing `/local/button-card.js` | 4/4 checks pass; inline registration message, Tile still works |
| Invalid native Tile (no `entity`) | 5/5 checks pass; HA `Configuration error` card, siblings usable |
| Restored sample dashboard | 3/3 checks pass; four tiles, no error card, community card mounted |

Runtime deviations, documented and non-blocking:

- The local Docker engine could not bind-mount workstation paths, so the disposable
  config was injected into the container with `docker create` + `docker cp` before
  start instead of the documented `--mount`.
- Ephemeral host ports were re-allocated on container restart; the origin was
  re-read with `docker port` each time.
- Real Home Assistant displays `Configuration error` for a Tile without `entity`,
  while the mocked fixture models `Specify an entity`. Error text is HA-owned.

Teardown: container removed, temporary config removed, throwaway scripts deleted,
browser contexts closed. Screenshots and check JSON live under ignored
`test-results/real-ha/`; Playwright writes its own run artifacts to
`test-results/playwright`, so a later `pnpm test:e2e` does not remove the real-HA
evidence. Real-HA screenshots were inspected: wide dashboard, modal, 390px narrow,
missing community resource, and invalid native config.

## Repository security

| Control | Evidence |
| --- | --- |
| Visibility | public: https://github.com/sincspecv/ha-touch |
| Ruleset `main: pull request and review` (id 29509727) | requires a pull request, 1 approval, and resolved review threads; repository admins bypass review requirements only |
| Ruleset `main: require verify` (id 29510051) | `verify` must pass on an up-to-date branch; no bypass actors, so CI cannot be overridden |
| Ruleset `main: block deletion and force-push` (id 29509728) | `deletion` + `non_fast_forward`, no bypass actors |
| Ruleset `release tags: immutable` (id 29509731) | `deletion` + `update` for `refs/tags/v*`; admins bypass |
| Secret scanning + push protection | enabled for the public repository |
| Dependabot alerts + security updates | enabled |
| CodeQL | `.github/workflows/codeql.yml` (`security-and-quality`, push/PR/weekly) |
| Private vulnerability reporting | enabled; `SECURITY.md` documents scope |
| Actions token | default `read`, pull-request creation/approval disabled; workflows declare `contents: read` |
| CI | green runs `49363440139` (1m4s) and `49365036622`; steps: install, typecheck, lint, unit, build, Chromium, e2e, artifact |
| CodeQL results | analysis on `b480ff2` completed with 0 results |


## Household deployment (2026-12-14)

| Item | Value |
| --- | --- |
| Instance | household Home Assistant `2026.12.2`, Chrome `157`, dashboard `ha-touch-dev` view `touch` (panel) |
| Artifact | commit `d62ad8a`, bundle SHA-256 `af77232b2892e8e9bde627a071b563739efd30dd7b7d5d5b727150aeb8568140`, `/config/www/ha-touch.js`; local = on-disk = HTTP digest |
| Preflight | full backup `pre-ha-touch` created before any write |
| Community card | Button Card `v7.1.1` installed via the built-in Marketplace; resource registered by the installer |
| Shell resource | `/local/ha-touch.js` registered as a JavaScript module via Settings → Dashboards → Resources |
| Helper | `input_boolean.ha_touch_demo` created via the Helpers UI |
| Verification | helpers functions present; all five cards; bidirectional state; unchanged node identity; modal open/inert/Escape/focus restore; Details ↔ Overview with URL unchanged; 390px single column with 44px targets; no console errors |
| Rollback path | delete dashboard → remove resource → remove `/config/www/ha-touch.js` → delete helper; restore `pre-ha-touch` only if config is broken |

Access note: the SSH add-on was required for the file copy; the resource, helper,
dashboard, and Marketplace steps ran through the authenticated browser session, with no
API token used.

## Handoff

| Item | Status | Evidence |
| --- | --- | --- |
| Automated suite green | done | see Automated acceptance |
| Real disposable Home Assistant checks | done | see evidence tables |
| Compatibility limitations and gaps documented | done | `docs/compatibility.md` |
| No live deployment, publication, release, or credentials | done | no remote; no secrets; `test-results/` and `dist/` ignored |

### Open questions

- Which Home Assistant/frontend versions should be supported, if any? No minimum is
  claimed from this single observed version.
- Is the version-sensitive lazy-upgrade path still needed on newer frontends?
- Which additional community cards and browsers matter for the family calendar and
  control-center goals?

Phase 1 stops here.