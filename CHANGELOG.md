# Changelog

Versions follow semver. The markup contract (`data-part` names, state attributes,
`--ruter-*` custom properties, `ruter:*` events) and the keys in `taxonomy.json` are public
API: changing or removing any of them is a major version.

## 0.4.0

- Control sizes: `size="sm|md|lg"` on `<ruter-pills>`, `<ruter-segmented>`, `<ruter-menu>` and
  `<ruter-map>` (map buttons), default `md`. Each size is a fixed height from the new tokens
  `--ruter-control-sm` (28px), `--ruter-control-md` (36px) and `--ruter-control-lg` (44px), with
  matching text size and inline padding.
- Breaking: removed `--ruter-map-control-size`; map buttons follow `size` (md is 36px, was 38px).
  Set `--ruter-control-md` or use `size` instead.
- Default controls changed to md: pills 36px (was ~34px), menu trigger and items 36px (was ~32px and
  ~36px), segmented 36px with 14px text (was ~31px with 12px text). Items no longer wrap their label.

## 0.3.0

- `<ruter-accordion>`: native `<details>` group with `exclusive` and open-on-link (`#id`), plus
  `ruter:accordion-toggle`.
- `<ruter-menu>`: popover disclosure menu with anchor positioning, arrow-key navigation and
  `ruter:menu-toggle` / `ruter:menu-select`.
- `<ruter-pills>` and `<ruter-segmented>`: CSS-only groups of links, buttons or labelled inputs.
- New tokens: `--ruter-divider`, `--ruter-outline`, `--ruter-outline-strong`, `--ruter-wash`,
  `--ruter-sunken`, `--ruter-highlight`, `--ruter-scroll-offset`.
- Demo: `demo/components.html`; the lab extension moved to `demo/lab-extension.css`.

## 0.2.0

- Renamed from dct-ui to ruter-ui: package `ruter-ui`, elements `<ruter-*>`, tokens `--ruter-*`,
  events `ruter:*`, cascade layer `ruter`, stylesheets `ruter.css` and `ruter-fonts.css`.
  Apps on 0.1.0 must update every name; there are no other changes.

## 0.1.0

First prototype.

- `<ruter-map>`, `<ruter-taxonomy-layer>`, `<ruter-route-line>`, `<ruter-legend>`: unstyled, light-DOM web components
- `taxonomy.json`: suitability, traffic, surface and transport scales with da/en/de labels
- `ruter.css`: the ruter base theme in cascade layers; `ruter-fonts.css`: Kontrapunkt Miki
