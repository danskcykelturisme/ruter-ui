# dct-ui

Shared UI for Dansk Cykelturisme's projects: **ruter.dk** (Django `web_app`) and
**lab.ruter.dk** (Rails, the `frem` repo). Prototype, `0.1.0`.

ruter.dk's embeddable widgets (`widget_app`) are out of scope and must not load this library.

## Three layers

| Layer | What | Where |
|---|---|---|
| **Primitives** | Unstyled Web Components: behaviour, structure, accessibility. Light DOM (no Shadow DOM), so any stylesheet — including Tailwind — can style them. | `src/elements/` → `dist/dct-ui.js` |
| **Data** | `taxonomy.json`: the road-taxonomy scales (suitability 1–7, traffic, surface, transport) with keys, colours and da/en/de labels. One source of truth for both apps. | `src/data/` → `dist/taxonomy.json` |
| **Theme** | `dct.css`: the DCT base theme in cascade layers, extendable per product. `dct-fonts.css`: Kontrapunkt Miki. | `theme/` → `dist/` |

## Components

```html
<dct-map center="12.578,55.686" zoom="13" protomaps-key="…" controls="zoom geolocate fullscreen">
  <dct-taxonomy-layer tiles="https://…/public.roadtaxonomy_tiles/{z}/{x}/{y}.pbf" mode="cycling"></dct-taxonomy-layer>
  <dct-route-line src="/routes/42.geojson" fit></dct-route-line>
  <dct-legend scale="suitability" reverse toggle></dct-legend>
</dct-map>
```

| Element | Attributes | Events |
|---|---|---|
| `<dct-map>` | `center`, `zoom`, `basemap` (`protomaps` \| `carto` \| `none` \| style URL), `protomaps-key`, `flavor`, `glyphs`, `controls`, `attribution` | `dct:map-ready` |
| `<dct-taxonomy-layer>` | `tiles`, `source-layer`, `mode` (`cycling` \| `hiking`), `property`, `hide`, `width-by`, `min-zoom` | `dct:feature-click` |
| `<dct-route-line>` | `src` or `.data`, `fit`, `dashed` | `dct:feature-click` |
| `<dct-legend>` | `scale`, `heading`, `no-heading`, `include-missing`, `reverse`, `toggle`, `keys`, `orientation` | `dct:legend-change` |

Full attribute docs are in each element's source header. `<dct-map>` exposes `.map` (the
`maplibregl.Map`) and `.whenReady()`, so apps keep full MapLibre access for anything app-specific.

Overlays (`<dct-taxonomy-layer>`, `<dct-route-line>`) draw beneath the basemap labels, in DOM order,
and re-attach themselves whenever the basemap style changes.

## The markup contract

Because primitives are unstyled, this is their public API. Changing it is a breaking change.

- **Parts:** `[data-part="canvas"]` (map); `heading`, `list`, `item`, `toggle`, `swatch`, `label` (legend)
- **State:** `data-state="on|off"`, `aria-pressed`, `data-kind="step|width|category"`, `data-dashed`, `data-key`
- **Per-item values:** `--dct-swatch`, `--dct-swatch-width`
- **Events:** `dct:map-ready`, `dct:feature-click`, `dct:legend-change`

## Theming

`dct.css` puts everything in named layers:

```css
@layer dct.vendor, dct.tokens, dct.base, dct.components;
```

CSS outside these layers always wins, whatever its specificity. A product extends the base theme
in three ways, lightest first:

```css
/* 1. Change tokens */
:root { --dct-accent: #043465; --dct-route-color: #e4572e; }

/* 2. Restyle one part */
dct-legend [data-part="swatch"] { border-radius: 3px; }

/* 3. Add your own layer, or use Tailwind */
@layer app { … }
```

Tokens are named by role (`--dct-accent`, `--dct-surface`, `--dct-route-color`), not by colour.
Map colours are read from CSS custom properties at runtime, so map theming is pure CSS too:
`--dct-route-color`, `--dct-route-casing`, `--dct-route-width`, `--dct-map-font`, and per-entry
data overrides `--dct-suitability-<key>`, `--dct-surface-<key>`, `--dct-transport-<key>`.
Components re-read tokens when a `class`, `style`, `data-theme` or `lang` attribute changes above
them; call `refreshTheme()` after other kinds of theme switches.

The base palette is a placeholder taken from ruter.dk. Confirm the DCT brand values with DCT.

**MapLibre's CSS** is imported by `dct.css` into the `dct.vendor` layer. Don't also load
`maplibre-gl.css` with a separate `<link>`: unlayered, it would override the theme's map chrome.

## Using it

dct-ui never imports MapLibre. Load it as your app already does and hand it over:

```js
import * as maplibregl from "maplibre-gl"
import { configure } from "dct-ui"
configure({ maplibregl })
```

A global `maplibregl` (UMD script tag) also works without `configure()`.

### Releases and vendoring

Pushing a tag that matches `package.json`'s version (`v0.2.0`) runs `.github/workflows/release.yml`,
which builds `dist/` and attaches it to a GitHub release as `dct-ui-<version>.tgz`.

Apps don't install from a registry: each vendors a pinned release into its own repo and commits it,
so upgrades are reviewable diffs and deploys never depend on a CDN. Keep `dist/` together:
`dct.css` loads `maplibre-gl.css` and `fonts/` by relative path, which both Propshaft and Django's
manifest storage rewrite when fingerprinting.

### lab.ruter.dk (Rails, importmap, Tailwind 4)

`bin/update-dct-ui 0.2.0` downloads the release into `vendor/dct-ui/` (an asset path) and records
the version in `vendor/dct-ui/VERSION`.

```ruby
# config/importmap.rb
pin "dct-ui", to: "dct-ui.js"
```

```erb
<%# Layout <head>. The first statement fixes the layer order: Tailwind's preflight below the DCT
    theme, Tailwind components and utilities above it. Then dct.css before Tailwind's stylesheet. %>
<style>@layer theme, base, dct, components, utilities;</style>
<%= stylesheet_link_tag "dct", "data-turbo-track": "reload" %>
<%= stylesheet_link_tag :app, "data-turbo-track": "reload" %>
```

```css
/* app/assets/tailwind/application.css: lab's extension sets DCT tokens,
   and Tailwind's theme reads from them */
:root { --dct-accent: #043465; --dct-paper: #fefaf7; }
@theme { --color-primary: var(--dct-accent); --color-page: var(--dct-paper); }
```

```js
import maplibregl from "maplibre-gl"
import { configure, taxonomy } from "dct-ui"
configure({ maplibregl })
```

### ruter.dk (Django `web_app` only)

Load it from a web_app-only partial, e.g. `templates/web_app/partials/dct_ui.html`, never from
`base.html` or `css/base.css` (the widgets extend those):

```django
{% load static %}
<link rel="stylesheet" href="{% static 'dct-ui/dct.css' %}">
<script type="module" src="{% static 'dct-ui/dct-ui.js' %}"></script>
```

### Server-side data

`dist/taxonomy.json` is plain JSON, so Django and Rails can read the same labels and colours for
server-rendered text (e.g. a segment's suitability in a detail view).

## Development

```sh
npm install
npm run dev     # builds, watches, serves http://localhost:5180/demo/
npm run build   # dist/
```

The demo (`demo/index.html`) shows the base theme and a "lab" extension side by side, cycling and
hiking modes, da/en/de labels, the legend as a filter, and `dct:feature-click`. Its route is sample
data; the road layer uses lab.ruter.dk's production tile server.

## Not done yet

- Tested against MapLibre 6.20 only. ruter.dk's web_app pages are on 4.7.1.
- An overlay added after the map has loaded draws on top, not at its DOM position.
- No automated tests; no `<dct-layer-switcher>`, `<dct-location-search>`, `<dct-tabs>` or `<dct-sheet>` yet.
- Kontrapunkt Miki (fonts and the demo's map glyphs) is a licensed typeface: keep this repo and
  package private.
