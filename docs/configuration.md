# Configuration

HA Touch is configured as one Lovelace card of type `custom:ha-touch`. See
`examples/dashboard.yaml` for a complete sample dashboard file.

## Shell

```yaml
type: custom:ha-touch
title: HA Touch            # optional brand label; defaults to "HA Touch"
navigation: auto           # optional: auto | rail | tabs (default auto)
appearance: dark           # optional: dark | light | auto (default dark)
pages:                     # required, at least one page
  - id: overview           # required, lowercase letters/digits with single hyphens
    title: Overview        # required, nonblank; rendered as the page heading
    icon: grid             # optional: home, media, camera, climate, light, list, calendar, grid
    spans: [7, 5, 12]      # optional: one 1-12 column span per card, wide layouts only
    cards:                 # required, at least one entry
      - type: tile
        entity: input_boolean.ha_touch_demo
        name: Demo tile
modal:                     # optional
  title: Demo controls     # required, nonblank
  card:                    # required for a usable modal; see below
    type: tile
    entity: input_boolean.ha_touch_demo
    name: Modal tile
```

Rules:

- `type` must be exactly `custom:ha-touch`.
- Page `id` must match `/^[a-z0-9]+(?:-[a-z0-9]+)*$/` and be unique. Duplicates are
  reported at the later index.
- Page, modal, and shell titles (when present) must not be blank.
- `navigation` is `auto` (default), `rail`, or `tabs`.
- `appearance` is `dark` (default), `light`, or `auto`.
- Page `icon` must be one of the listed names; without it the page shows a monogram.
- Page `spans` must contain one integer from 1 to 12 per card. Wide layouts only.
- Every page needs at least one card entry.
- Unknown shell keys are rejected, except the opaque Home Assistant metadata
  `index`, `view_index`, `view_layout`, `layout_options`, `grid_options`,
  `visibility`, `disabled`. HA Touch accepts and ignores those values.
- Page and modal objects are strict: unknown keys are rejected.
- A missing `modal.card` does not invalidate the shell. The modal slot reports the
  malformed entry inline when the modal opens.

Diagnostics are prefixed with `HA Touch: ` and name the path, for example:

```
HA Touch: pages[1].id: Page id "overview" duplicates pages[0].id.
HA Touch: pages[0].title: Title is required.
```

Root failures throw synchronously from `setConfig`, so a dashboard with an invalid
shell keeps any previous valid display.

## Cards

Every entry under `cards` (and `modal.card`) is an opaque Home Assistant card
configuration:

- it must be a non-null, non-array object with a nonblank, whitespace-free `type`;
- the original object is passed to Home Assistant unchanged, including nested
  references, entity ids, `false`/`0` values, and unknown options;
- HA Touch does not parse entity ids, templates, stack internals, or card options.

Malformed entries are reported at their indexed path with
`Expected a card object with a nonblank type.` and never affect sibling cards:

```
pages[0].cards[1]: Expected a card object with a nonblank type.
modal.card: Expected a card object with a nonblank type.
```

## Navigation

- `auto` (default): a left icon rail when the card is at least 960px wide, and a
  horizontal tab row below that. Resolved from the card's own width, not the viewport,
  so it follows the panel column and responds to resizes.
- `rail`: always the left rail. `tabs`: always the horizontal row.
- Rail mode shows a brand monogram, one icon or monogram per page, and the page label.
  Tabs show the same controls inline. Page buttons keep `aria-pressed` in both modes.
- When `modal` is configured, its action appears as a trailing nav control (sliders
  icon, labelled with `modal.title`) and opens the dialog; it is not a page and has no
  `aria-pressed` state. In tabs mode it stays visible outside the horizontally scrolling
  page-tab group and collapses to its icon at card widths up to 34rem while keeping
  its accessible name.
- The brand is the shell `title` initials; the active page title is the page `h1`.
  The page section carries `data-page-id` and is labelled by that heading.

## Appearance

- `dark` (default): warm charcoal ground, warm off-white text, amber accent.
- `light`: warm cream ground, ink text, the same amber accent.
- `auto`: follows `prefers-color-scheme`; the shell updates when the scheme changes.
- Colour is carried by state inside cards, not by the shell: amber for active, cool
  blue for idle, green for presence. Those are the embedded cards' own styles.

### Native-card theme

The shell palette does not restyle embedded cards. For the native cards inside the
same view, ship `examples/ha_touch_theme.yaml`:

1. Save it as `<config>/themes/ha_touch.yaml`.
2. Load the folder in `configuration.yaml` (standalone files in `themes/` are not
   discovered without this):

   ```yaml
   frontend:
     themes: !include_dir_merge_named themes
   ```

3. Developer tools → Actions → `frontend.reload_themes`.
4. Add `theme: ha_touch` to the dashboard **view** that holds the HA Touch card.
   A view-level theme leaves every other dashboard untouched.

The theme declares `modes.dark`, so Home Assistant treats it as a dark theme and
light-mode defaults do not leak into native cards. `theme` is a Lovelace view key,
not a HA Touch shell key; shell `appearance` stays independent.

Override the shell palette from a Home Assistant theme or card-mod-style variable set:

```yaml
--ha-touch-bg
--ha-touch-card
--ha-touch-ink
--ha-touch-muted
--ha-touch-line
--ha-touch-accent
--ha-touch-accent-ink
--ha-touch-active-bg
--ha-touch-active-ink
```

## What HA Touch does not configure

There is no editor, picker metadata, API client, or entity subscription. Cards keep
their own behavior: Tile and Button Card tap actions, stack layout, visibility
handling by Home Assistant, and error cards such as `Specify an entity`.

`visibility`, `layout_options`, and `grid_options` on the HA Touch card itself are
Home Assistant card metadata, not something HA Touch applies to embedded cards.

## Layout

Below 48rem the page grid is one column. From 48rem it is a 12-column grid and each
slot uses its `spans` value; without `spans`, slots take 6 columns and a lone last
slot takes all 12. Spans are ignored on narrow layouts, where every slot is full
width. Nested stacks keep Home Assistant's own layout untouched. HA Touch does not
use fixed viewport heights or alter Home Assistant chrome.