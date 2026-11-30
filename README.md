# ruter-ui

Shared UI for Dansk Cykelturisme's projects: **ruter.dk** (Django `web_app`) and
**lab.ruter.dk** (Rails, the `frem` repo). Prototype, `0.2.0`.

ruter.dk's embeddable widgets (`widget_app`) are out of scope and must not load this library.

## Three layers

| Layer | What | Where |
|---|---|---|
| **Primitives** | Unstyled Web Components: behaviour, structure, accessibility. Light DOM (no Shadow DOM), so any stylesheet — including Tailwind — can style them. | `src/elements/` → `dist/ruter-ui.js` |
| **Data** | `taxonomy.json`: the road-taxonomy scales (suitability 1–7, traffic, surface, transport) with keys, colours and da/en/de labels. One source of truth for both apps. | `src/data/` → `dist/taxonomy.json` |
| **Theme** | `ruter.css`: the ruter base theme in cascade layers, extendable per product. `ruter-fonts.css`: Kontrapunkt Miki. | `theme/` → `dist/` |

## Components

```html
<ruter-map center="12.578,55.686" zoom="13" protomaps-key="…" controls="zoom geolocate fullscreen">
  <ruter-taxonomy-layer tiles="https://…/public.roadtaxonomy_tiles/{z}/{x}/{y}.pbf" mode="cycling"></ruter-taxonomy-layer>
  <ruter-route-line src="/routes/42.geojson" fit></ruter-route-line>
  <ruter-legend scale="suitability" reverse toggle></ruter-legend>
</ruter-map>
```

| Element | Attributes | Events |
|---|---|---|
| `<ruter-map>` | `center`, `zoom`, `basemap` (`protomaps` \| `carto` \| `none` \| style URL), `protomaps-key`, `flavor`, `glyphs`, `controls`, `attribution` | `ruter:map-ready` |
| `<ruter-taxonomy-layer>` | `tiles`, `source-layer`, `mode` (`cycling` \| `hiking`), `property`, `hide`, `width-by`, `min-zoom` | `ruter:feature-click` |
| `<ruter-route-line>` | `src` or `.data`, `fit`, `dashed` | `ruter:feature-click` |
| `<ruter-legend>` | `scale`, `heading`, `no-heading`, `include-missing`, `reverse`, `toggle`, `keys`, `orientation` | `ruter:legend-change` |

Full attribute docs are in each element's source header. `<ruter-map>` exposes `.map` (the
`maplibregl.Map`) and `.whenReady()`, so apps keep full MapLibre access for anything app-specific.

Overlays (`<ruter-taxonomy-layer>`, `<ruter-route-line>`) draw beneath the basemap labels, in DOM order,
and re-attach themselves whenever the basemap style changes.

## The markup contract

Because primitives are unstyled, this is their public API. Changing it is a breaking change.

- **Parts:** `[data-part="canvas"]` (map); `heading`, `list`, `item`, `toggle`, `swatch`, `label` (legend)
- **State:** `data-state="on|off"`, `aria-pressed`, `data-kind="step|width|category"`, `data-dashed`, `data-key`
- **Per-item values:** `--ruter-swatch`, `--ruter-swatch-width`
- **Events:** `ruter:map-ready`, `ruter:feature-click`, `ruter:legend-change`

## Theming

`ruter.css` puts everything in named layers:

```css
@layer ruter.vendor, ruter.tokens, ruter.base, ruter.components;
```

CSS outside these layers always wins, whatever its specificity. A product extends the base theme
in three ways, lightest first:

```css
/* 1. Change tokens */
:root { --ruter-accent: #043465; --ruter-route-color: #e4572e; }

/* 2. Restyle one part */
ruter-legend [data-part="swatch"] { border-radius: 3px; }

/* 3. Add your own layer, or use Tailwind */
@layer app { … }
```

Tokens are named by role (`--ruter-accent`, `--ruter-surface`, `--ruter-route-color`), not by colour.
Map colours are read from CSS custom properties at runtime, so map theming is pure CSS too:
`--ruter-route-color`, `--ruter-route-casing`, `--ruter-route-width`, `--ruter-map-font`, and per-entry
data overrides `--ruter-suitability-<key>`, `--ruter-surface-<key>`, `--ruter-transport-<key>`.
Components re-read tokens when a `class`, `style`, `data-theme` or `lang` attribute changes above
them; call `refreshTheme()` after other kinds of theme switches.

The base palette is a placeholder taken from ruter.dk. Confirm the brand values with DCT.

**MapLibre's CSS** is imported by `ruter.css` into the `ruter.vendor` layer. Don't also load
`maplibre-gl.css` with a separate `<link>`: unlayered, it would override the theme's map chrome.

## Using it

ruter-ui never imports MapLibre. Load it as your app already does and hand it over:

```js
import * as maplibregl from "maplibre-gl"
import { configure } from "ruter-ui"
configure({ maplibregl })
```

A global `maplibregl` (UMD script tag) also works without `configure()`.

### Releases and vendoring

Pushing a tag that matches `package.json`'s version (`v0.2.0`) runs `.github/workflows/release.yml`,
which builds `dist/` and attaches it to a GitHub release as `ruter-ui-<version>.tgz`.

Apps don't install from a registry: each vendors a pinned release into its own repo and commits it,
so upgrades are reviewable diffs and deploys never depend on a CDN. Keep `dist/` together:
`ruter.css` loads `maplibre-gl.css` and `fonts/` by relative path, which both Propshaft and Django's
manifest storage rewrite when fingerprinting.

### lab.ruter.dk (Rails, importmap, Tailwind 4)

`bin/update-ruter-ui 0.2.0` downloads the release into `vendor/ruter-ui/` (an asset path) and records
the version in `vendor/ruter-ui/VERSION`.

```ruby
# config/importmap.rb
pin "ruter-ui", to: "ruter-ui.js"
```

```erb
<%# Layout <head>. The first statement fixes the layer order: Tailwind's preflight below the ruter
    theme, Tailwind components and utilities above it. Then ruter.css before Tailwind's stylesheet. %>
<style>@layer theme, base, ruter, components, utilities;</style>
<%= stylesheet_link_tag "ruter", "data-turbo-track": "reload" %>
<%= stylesheet_link_tag :app, "data-turbo-track": "reload" %>
```

```css
/* app/assets/tailwind/application.css: lab's extension sets ruter tokens,
   and Tailwind's theme reads from them */
:root { --ruter-accent: #043465; --ruter-paper: #fefaf7; }
@theme { --color-primary: var(--ruter-accent); --color-page: var(--ruter-paper); }
```

```js
import maplibregl from "maplibre-gl"
import { configure, taxonomy } from "ruter-ui"
configure({ maplibregl })
```

### ruter.dk (Django `web_app` only)

Load it from a web_app-only partial, e.g. `templates/web_app/partials/ruter_ui.html`, never from
`base.html` or `css/base.css` (the widgets extend those):

```django
{% load static %}
<link rel="stylesheet" href="{% static 'ruter-ui/ruter.css' %}">
<script type="module" src="{% static 'ruter-ui/ruter-ui.js' %}"></script>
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
hiking modes, da/en/de labels, the legend as a filter, and `ruter:feature-click`. Its route is sample
data; the road layer uses lab.ruter.dk's production tile server.

## Not done yet

- Tested against MapLibre 6.20 only. ruter.dk's web_app pages are on 4.7.1.
- An overlay added after the map has loaded draws on top, not at its DOM position.
- No automated tests; no `<ruter-layer-switcher>`, `<ruter-location-search>`, `<ruter-tabs>` or `<ruter-sheet>` yet.
- Kontrapunkt Miki (fonts and the demo's map glyphs) is a licensed typeface: keep this repo and
  package private.
