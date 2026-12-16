# Household server install runbook

This is the step-by-step procedure for putting HA Touch on the real Home Assistant
instance. It is a runbook, not an authorization: per `AGENTS.md`, executing it needs
your explicit go-ahead, a named rollback path, and a disposable-first check.

Scope: one dedicated dashboard, one resource, one bundle file. No `configuration.yaml`
edits, no `.storage` edits, no API tokens, no kiosk mode, no change to existing
dashboards.

## 0. Preflight (no configuration changes)

1. **Record the version.** Settings → About. Write down the Home Assistant and
   frontend versions. Only `2026.12.1` has been verified end to end so far; UI labels
   below assume a 2026.x frontend.
2. **Create a backup.** Settings → System → Backups → Create backup → Full. This writes
   a backup archive, not configuration. Wait for it to finish and confirm it appears in
   the list. A restore is destructive: it reverts everything since the archive and
   restarts Home Assistant, so targeted rollback (step 7) is preferred.
3. **Confirm file access** to `<config>` (SSH, Samba, or the File editor app) and that
   `<config>/www` exists or can be created.
4. **Confirm the community card.** Settings → Dashboards → Resources. Button Card must
   be present (Marketplace 2026.11+ or HACS auto-register it). If it is absent,
   install it through the Marketplace/HACS UI; do not hand-copy files that HACS
   manages.
5. **Pick an expendable entity.** Either create a Toggle helper named `HA Touch Demo`
   (Settings → Devices & Services → Helpers → Create Helper → Toggle) and confirm its
   entity id is `input_boolean.ha_touch_demo`, or plan to replace every sample entity
   id in step 5. Never point the sample at a household-critical entity.

## 1. Build and record the artifact

Build from the commit you intend to deploy, and record the digest so the server copy is
provably the reviewed bundle:

```sh
git rev-parse --short HEAD
pnpm install --frozen-lockfile
pnpm build
shasum -a 256 dist/ha-touch.js
```

Keep the commit, digest, and version from step 0 together; they are the deploy record.

## 2. Copy the bundle

```sh
ssh <host> 'mkdir -p /config/www'
scp dist/ha-touch.js <host>:/config/www/ha-touch.js
ssh <host> 'sha256sum /config/www/ha-touch.js'
```

The remote digest must equal the local one. Home Assistant OS images provide
`sha256sum`; a macOS SSH target uses `shasum -a 256`.

## 3. Register the resource

Settings → Dashboards → Resources → Add resource:

- URL: `/local/ha-touch.js`
- Resource type: **JavaScript module**

Create, then hard-reload a dashboard. In the browser console on that page:

```js
typeof window.loadCardHelpers;                       // "function"
typeof (await window.loadCardHelpers()).createCardElement; // "function"
```

Both must be `function`. If the resource is missing or mis-typed, the card shows
`Home Assistant card helpers are unavailable` or never registers as `ha-touch`.

Avoid a query string on the first install. When you later replace the bundle, bump the
resource URL instead of relying on cache hints:

```
/local/ha-touch.js?v=<first-8-of-sha>
```

## 4. Create the dedicated dashboard

Settings → Dashboards → Add dashboard → **New dashboard from scratch**:

- Title: `HA Touch (dev)`
- URL: `ha-touch-dev`
- Show in sidebar: yes, for now

Open it, then **Edit dashboard → Take control** if the editor offers it (a fresh
storage dashboard is already editable).

## 5. Add the panel view and card

1. Edit the view (pencil icon) → **View type: Panel** → Save.
   Panel gives the card the full content width; it does not hide Home Assistant chrome.
2. **Add card → Manual** (YAML), then paste the card body from
   `examples/dashboard.yaml` — the object under `cards:`, not the whole file. It starts
   with:

   ```yaml
   type: custom:ha-touch
   title: HA Touch
   pages:
     - id: overview
       ...
   ```

   Do not paste the dashboard document itself (`title:` + `views:`); that shape belongs
   in a YAML-mode dashboard file, not in a storage dashboard's card editor.
3. Save. If you chose to keep household entity ids, replace every
   `input_boolean.ha_touch_demo` occurrence before saving.

Storage-mode dashboards are written through Home Assistant's own API; never edit
`.storage/` files or hand-write this dashboard into YAML.

## 6. Verify (disposable-helper write test)

| Check | Expected |
| --- | --- |
| Shell renders | `HA Touch` heading, page buttons `Overview` / `Details`, nav item `Demo controls` |
| Chrome intact | Home Assistant sidebar and toolbar still visible; no fullscreen/kiosk |
| Composition | Demo tile, Community button, Horizontal tile, Vertical tile one, Vertical tile two |
| Live state, native → others | Tap `Demo tile` → On; Community button and both nested tiles read On |
| Live state, community → native | Tap `Community button` → Off; all native tiles read Off |
| No recreation | Cards keep their scroll/focus state across state updates; no flicker |
| Modal | Nav item `Demo controls` shows a dialog, focus starts on Close, background is inert |
| Modal state | Tap `Modal tile`; Overview cards behind it reflect the change |
| Escape | Closes the modal and returns focus to the trigger |
| Navigation | Details → Overview works; the browser URL does not change between pages |
| Narrow width | At a phone-width window, one column, no horizontal scrollbar, 44px targets |
| Console | No errors; the two helper checks from step 3 pass |

Every write in this section is a tap on the disposable helper. Nothing here changes
configuration, resources, or files; the view, dashboard, and bundle stay as saved in
steps 3–5.

Error-path probing is deliberately not part of this run. A nonexistent entity in a valid
card renders as `unavailable`, not as an error card; Home Assistant's `Configuration
error` card appears only for an invalid card config, such as a Tile with no `entity`
key. Those paths are covered against the disposable instance (see
`docs/compatibility.md`). Do not save broken cards on the household dashboard.

## 7. Targeted rollback

Do the smallest thing that restores the previous state:

1. Edit the dashboard → delete the HA Touch card, or delete the `HA Touch (dev)`
   dashboard entirely.
2. Settings → Dashboards → Resources → delete the `/local/ha-touch.js` entry.
3. `ssh <host> 'rm /config/www/ha-touch.js'`.
4. Delete the Toggle helper only if it was created for this test.
5. Uninstall Button Card only if this run installed it and nothing else uses it.

Restore the step-0 backup only if the configuration itself is broken. A restore reverts
every unrelated change made since the backup and restarts Home Assistant.

## 8. After it works

- Write the version, commit, and bundle digest into the deploy note (or `PLANS.md` if
  you want it in-repo).
- Decide separately whether to keep the dashboard in the sidebar, to cut a `v0.1.0`
  release from the same commit, and whether the wall device needs its own user or
  browser settings. Those are not part of this runbook.

## Notes and limits

- No minimum or maximum Home Assistant version is claimed. If UI labels differ from
  this runbook, read the instance's version and adjust through the Settings UI instead
  of guessing file paths.
- The sample references only `input_boolean.ha_touch_demo`; no household entities,
  tokens, or private URLs.
- Installed cards run as trusted code in the user's Home Assistant session. HA Touch
  isolates errors per slot; it does not sandbox them.
