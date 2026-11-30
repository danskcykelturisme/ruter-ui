# Changelog

Versions follow semver. The markup contract (`data-part` names, state attributes,
`--ruter-*` custom properties, `ruter:*` events) and the keys in `taxonomy.json` are public
API: changing or removing any of them is a major version.

## 0.2.0

- Renamed from dct-ui to ruter-ui: package `ruter-ui`, elements `<ruter-*>`, tokens `--ruter-*`,
  events `ruter:*`, cascade layer `ruter`, stylesheets `ruter.css` and `ruter-fonts.css`.
  Apps on 0.1.0 must update every name; there are no other changes.

## 0.1.0

First prototype.

- `<ruter-map>`, `<ruter-taxonomy-layer>`, `<ruter-route-line>`, `<ruter-legend>`: unstyled, light-DOM web components
- `taxonomy.json`: suitability, traffic, surface and transport scales with da/en/de labels
- `ruter.css`: the ruter base theme in cascade layers; `ruter-fonts.css`: Kontrapunkt Miki
