# ruter-ui

Shared UI for Dansk Cykelturisme's projects: **ruter.dk** (Django `web_app`) and
**lab.ruter.dk** (Rails, the `frem` repo). Prototype.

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
| `<ruter-map>` | `size`, `center`, `zoom`, `basemap` (`protomaps` \| `carto` \| `none` \| style URL), `protomaps-key`, `flavor`, `glyphs`, `controls`, `attribution` | `ruter:map-ready` |
| `<ruter-taxonomy-layer>` | `tiles`, `source-layer`, `mode` (`cycling` \| `hiking`), `property`, `hide`, `width-by`, `min-zoom` | `ruter:feature-click` |
| `<ruter-route-line>` | `src` or `.data`, `fit`, `dashed` | `ruter:feature-click` |
| `<ruter-legend>` | `scale`, `heading`, `no-heading`, `include-missing`, `reverse`, `toggle`, `keys`, `orientation` | `ruter:legend-change` |
| `<ruter-accordion>` | `exclusive` | `ruter:accordion-toggle` |
| `<ruter-dropdown-menu>` | `size`, `variant`, `placement` (`start` \| `end`) | `ruter:dropdown-menu-toggle`, `ruter:dropdown-menu-select` |
| `<ruter-pills>` | `size`, `variant` (CSS only) | none |
| `<ruter-toggle-group>` | `size` (CSS only) | none |
| `<ruter-select>` | `size`, `variant` (CSS only) | native `change` |

`size` (`sm` \| `md` \| `lg`, default `md`) gives every control one of three shared fixed heights:
28, 36 and 44px (`--ruter-control-sm`, `-md`, `-lg`). It also sets the text size and inline padding, so
a dropdown-menu trigger, pills, a select and a toggle group of one size line up in a row. On `<ruter-map>` it sizes
the map buttons; on `<ruter-dropdown-menu>` both the trigger and the items in its content.

`variant` picks the button style: `primary` (filled accent), `outline`, `ghost` (no fill until hover)
or `muted` (a sunken fill). `<ruter-dropdown-menu>` takes all four and defaults to `ghost`; `<ruter-pills>` and `<ruter-select>`
take `outline` (default), `ghost` and `muted`, since a row of filled pills would leave nothing to show the
selected one. Selected pills are filled with the accent in every variant.

Full attribute docs are in each element's source header. `<ruter-map>` exposes `.map` (the
`maplibregl.Map`) and `.whenReady()`, so apps keep full MapLibre access for anything app-specific.

Overlays (`<ruter-taxonomy-layer>`, `<ruter-route-line>`) draw beneath the basemap labels, in DOM order,
and re-attach themselves whenever the basemap style changes.

### Page components

These enhance markup the server renders, so Django and Rails templates keep full control of the HTML,
and most of it works before (or without) JavaScript.

```html
<!-- Native <details>. exclusive = one open at a time. Links to #tip-faerger open that entry. -->
<ruter-accordion exclusive>
  <details data-part="item" id="tip-faerger">
    <summary data-part="trigger">Kan jeg tage cyklen med på færgen?<span data-part="marker" aria-hidden="true"></span></summary>
    <div data-part="content">…</div>
  </details>
</ruter-accordion>

<!-- A popover dropdown menu, positioned with CSS anchor positioning (JS fallback for older browsers) -->
<ruter-dropdown-menu>
  <button type="button" data-part="trigger">Ruter <span data-part="chevron" aria-hidden="true"></span></button>
  <div data-part="content">
    <a data-part="item" href="/ruter/national" aria-current="page"><span data-part="swatch" style="--ruter-swatch: #2a6ebb"></span>National Cykelrute</a>
  </div>
</ruter-dropdown-menu>

<!-- CSS only. Items can be links, buttons or <label>s wrapping a radio/checkbox. -->
<ruter-pills>
  <a data-part="item" href="#forberedelse">Forberedelse og planlægning</a>
</ruter-pills>

<!-- CSS only. Wraps a native <select>; the theme draws the chevron. -->
<ruter-select>
  <select name="region"><option>Hele Danmark</option><option>Sjælland</option></select>
</ruter-select>

<ruter-toggle-group aria-label="Sprog">
  <form method="post" action="/i18n/setlang/"><button data-part="item" name="language" value="da" aria-pressed="true">DA</button></form>
  <form method="post" action="/i18n/setlang/"><button data-part="item" name="language" value="en" aria-pressed="false">EN</button></form>
</ruter-toggle-group>
```

Pills and toggle-group items are "on" when they carry `aria-current` (links), `aria-pressed="true"`
(toggle buttons), `aria-selected="true"` (tabs), `data-state="on"`, or wrap a checked input. The theme
reads the state your markup already has to declare for accessibility, so there's nothing extra to keep in sync.

`<ruter-dropdown-menu>` is a disclosure (a button plus a list of links), not an ARIA `menu`: that fits site
navigation and keeps links behaving as links. Its content stays hidden until the element upgrades, so keep
the same links reachable elsewhere for no-JS visitors (a footer or the mobile menu).

## The markup contract

Because primitives are unstyled, this is their public API. Changing it is a breaking change.

- **Parts:** `[data-part="canvas"]` (map); `heading`, `list`, `item`, `toggle`, `swatch`, `label` (legend);
  `item`, `trigger`, `marker`, `content` (accordion); `trigger`, `chevron`, `content`, `item`, `swatch`,
  `separator` (dropdown menu); `item` (pills, toggle group); a native `<select>` child (select)
- **Size:** `size="sm|md|lg"` on `<ruter-map>`, `<ruter-dropdown-menu>`, `<ruter-pills>`, `<ruter-toggle-group>`, `<ruter-select>`
- **Variant:** `variant="primary|outline|ghost|muted"` on `<ruter-dropdown-menu>`; `outline|ghost|muted` on `<ruter-pills>`, `<ruter-select>`
- **State:** `data-state="on|off"`, `aria-pressed`, `data-kind="step|width|category"`, `data-dashed`, `data-key`
  (legend); `data-state="targeted"` on an accordion item just linked to; `data-state="open|closed"` on
  `<ruter-dropdown-menu>`; `aria-current` / `aria-pressed` / `aria-selected` / `data-state="on"` / `:checked` (pills, toggle group)
- **Per-item values:** `--ruter-swatch`, `--ruter-swatch-width`
- **Events:** `ruter:map-ready`, `ruter:feature-click`, `ruter:legend-change`, `ruter:accordion-toggle`,
  `ruter:dropdown-menu-toggle`, `ruter:dropdown-menu-select`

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
Set `--ruter-control-sm`, `--ruter-control-md` and `--ruter-control-lg` to change the three control
heights everywhere at once; use them for an app's own buttons and inputs so they line up with ruter controls.
Set `--ruter-scroll-offset` to the height of a sticky header, so linked-to accordion entries aren't hidden under it.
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

`demo/` is a docs site laid out like shadcn/ui's: a sidebar with Getting started (Introduction, Theming)
and one page per component, A–Z, map components included. Each page shows live previews with their markup
under a "Code" toggle (captured before the components upgrade), an API table, and an event log. The header's
theme switch (base theme or the "lab" extension in `demo/lab-extension.css`) carries between pages.

- `demo/docs.js` and `demo/docs.css`: the shell. Add a page by adding it to the `nav` list in `docs.js`.
- Map pages use lab.ruter.dk's production tile server and a sample route (`demo/sample-route.geojson`).

### GitHub Pages

`.github/workflows/pages.yml` publishes the docs site on every push to `main`, via `npm run build:pages`
(`scripts/build-pages.mjs` assembles `_site/`). It is skipped while the repository is private, since the
Free plan has no Pages for private repositories. To turn it on: make the repository public, set
Settings → Pages → Source to "GitHub Actions", add the Pages domain to the Protomaps key's allowed
origins, and check the tile server accepts requests from it.

The published site leaves out Kontrapunkt Miki (fonts and map glyphs), which is licensed: text falls back to
the system font and map labels to the basemap's. Check Miki's licence before publishing it.

## Not done yet

- Tested against MapLibre 6.20 only. ruter.dk's web_app pages are on 4.7.1.
- An overlay added after the map has loaded draws on top, not at its DOM position.
- No automated tests; no `<ruter-layer-switcher>`, `<ruter-location-search>`, `<ruter-tabs>` or `<ruter-sheet>` yet.
- `<ruter-dropdown-menu>`'s JS fallback (for browsers without CSS anchor positioning) is untested.
- Kontrapunkt Miki (fonts and the demo's map glyphs) is a licensed typeface: keep this repo and
  package private.
