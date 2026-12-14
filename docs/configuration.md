# Configuration

HA Touch is configured as one Lovelace card of type `custom:ha-touch`. See
`examples/dashboard.yaml` for a complete sample dashboard file.

## Shell

```yaml
type: custom:ha-touch
title: HA Touch            # optional; defaults to the label "HA Touch"
pages:                     # required, at least one page
  - id: overview           # required, lowercase letters/digits with single hyphens
    title: Overview        # required, nonblank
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

## What HA Touch does not configure

There is no editor, picker metadata, API client, or entity subscription. Cards keep
their own behavior: Tile and Button Card tap actions, stack layout, visibility
handling by Home Assistant, and error cards such as `Specify an entity`.

`visibility`, `layout_options`, and `grid_options` on the HA Touch card itself are
Home Assistant card metadata, not something HA Touch applies to embedded cards.

## Layout

The shell lays page cards out in a CSS grid: one column under a 48rem shell width,
two `minmax(0, 1fr)` columns from 48rem, and the last odd slot spanning both columns
on wide layouts. Nested stacks keep Home Assistant's own layout untouched. HA Touch
does not use fixed viewport heights or alter Home Assistant chrome.