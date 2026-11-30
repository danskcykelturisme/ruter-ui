# Changelog

Versions follow semver. The markup contract (`data-part` names, state attributes,
`--dct-*` custom properties, `dct:*` events) and the keys in `taxonomy.json` are public
API: changing or removing any of them is a major version.

## 0.1.0

First prototype.

- `<dct-map>`, `<dct-taxonomy-layer>`, `<dct-route-line>`, `<dct-legend>`: unstyled, light-DOM web components
- `taxonomy.json`: suitability, traffic, surface and transport scales with da/en/de labels
- `dct.css`: the DCT base theme in cascade layers; `dct-fonts.css`: Kontrapunkt Miki
