# ruter-ui

Web components, road-taxonomy data and a base theme for Dansk Cykelturisme's route maps and sites.
Prototype.

**Docs and live examples: [danskcykelturisme.github.io/ruter-ui](https://danskcykelturisme.github.io/ruter-ui/)**

## Three layers

| Layer | What | Where |
|---|---|---|
| **Primitives** | Unstyled Web Components: behaviour, structure, accessibility. Light DOM (no Shadow DOM), so any stylesheet can style them. | `src/elements/` → `dist/ruter-ui.js` |
| **Data** | `taxonomy.json`: the road-taxonomy scales (suitability 1–7, traffic, surface, transport) with keys, colours and da/en/de labels. One source of truth for every app. | `src/data/` → `dist/taxonomy.json` |
| **Theme** | `ruter.css`: the ruter base theme in cascade layers, extendable per product. `ruter-fonts.css`: Kontrapunkt Miki. | `theme/` → `dist/` |
| **Icons** | The shared UI icons (copied from Lucide, so ruter-ui owns them), as `<ruter-icon>` and as one SVG file each. | `icons/` → `dist/icons/`, `dist/icons.json`, bundled into `dist/ruter-ui.js` |
| **Symbols** | Full-colour SVG symbols for POIs, facilities, route types, certifications and landmarks, plus `symbols.json` listing them. | `symbols/` → `dist/symbols/`, `dist/symbols.json` |

## Components

```html
<ruter-map center="12.578,55.686" zoom="13" protomaps-key="…">
  <ruter-map-controls position="top-right">
    <ruter-button-group orientation="vertical"><ruter-map-zoom-in></ruter-map-zoom-in><ruter-map-zoom-out></ruter-map-zoom-out></ruter-button-group>
    <ruter-map-geolocate></ruter-map-geolocate>
    <ruter-map-fullscreen></ruter-map-fullscreen>
  </ruter-map-controls>
  <ruter-taxonomy-layer tiles="https://…/public.roadtaxonomy_tiles/{z}/{x}/{y}.pbf" mode="cycling"></ruter-taxonomy-layer>
  <ruter-route-line src="/routes/42.geojson" fit></ruter-route-line>
  <ruter-legend scale="suitability" reverse toggle></ruter-legend>
</ruter-map>
```

| Element | Attributes | Events |
|---|---|---|
| `<ruter-map>` | `size`, `center`, `zoom`, `min-zoom`, `max-zoom`, `max-bounds`, `preserve-drawing-buffer`, `basemap` (`protomaps` \| `carto` \| `none` \| style URL), `protomaps-key`, `flavor`, `glyphs`, `controls`, `attribution`, `gestures` (`locked` \| `cooperative`), `locked-text`, `unlocked-text` | `ruter:map-ready`, `ruter:map-lock-change`, `ruter:map-fullscreen-change` |
| `<ruter-map-controls>` | `position` (`top-left` \| `top-right` \| `bottom-left` \| `bottom-right`) (CSS only) | none |
| `<ruter-map-zoom-in>`, `<ruter-map-zoom-out>`, `<ruter-map-compass>` | `label` | native `click` |
| `<ruter-map-fullscreen>`, `<ruter-map-globe>` | `pressed`, `label` | `ruter:pressed-change`, native `click` |
| `<ruter-map-geolocate>` | `zoom`, `label` | `ruter:geolocate`, `ruter:geolocate-error`, `ruter:pressed-change` |
| `<ruter-map-scale>` | `unit` (`metric` \| `imperial` \| `nautical`), `max-width` | none |
| `<ruter-map-attribution>` | `open`, `label` | `ruter:open-change`, `ruter:open-change-complete` |
| `<ruter-map-terrain>` | `pressed`, `source` or `src` / `tiles`, `encoding`, `exaggeration`, `label` | `ruter:pressed-change` |
| `<ruter-map-button>` | `icon`, `label`, `pressed`, `expanded`, `panel` (a `<ruter-panel>`'s id: the button toggles it), `disabled` | native `click` |
| `<ruter-taxonomy-layer>` | `tiles`, `source-layer`, `mode` (`cycling` \| `hiking`), `property`, `hide`, `width-by`, `min-zoom`, `interactive`, `interactive-min-zoom`, `selected`, `inert`; `.filter` | `ruter:feature-click`, `ruter:feature-select` |
| `<ruter-route-line>` | `src` or `.data`, `fit`, `dashed`, `inert` | `ruter:feature-click` |
| `<ruter-node-network-layer>` | `src` or `.data`, `node-min-zoom`, `selected`, `inert`; `.selectedIds`, `.nodesInView()` | `ruter:feature-click`, `ruter:nodes-in-view-change` |
| `<ruter-location-search>` | `label`, `placeholder`, `endpoint`, `bbox`, `limit`, `min-length`, `delay`, `size`; `.geocoder`, `.value`, `.results`, `.clear()` | `ruter:location-select` |
| `<ruter-legend>` | `scale`, `heading`, `no-heading`, `include-missing`, `reverse`, `toggle`, `keys`, `orientation`, `loop-focus` | `ruter:value-change`, `ruter:legend-change` |
| `<ruter-panel>` | `open`, `side` (`start` \| `end`) | `ruter:open-change`, `ruter:open-change-complete`, `ruter:panel-toggle` |
| `<ruter-accordion>` | `multiple`, `disabled` (also on an item) | `ruter:open-change`, `ruter:open-change-complete`, `ruter:accordion-toggle` |
| `<ruter-badge>` | `size`, `variant`, `color` (CSS only) | none |
| `<ruter-button>` | `size`, `variant`, `color`, `shape` (`rounded` \| `pill`), `square`, `inset` (CSS only) | native `click` / form submit |
| `<ruter-button-group>` | `orientation` (`horizontal` \| `vertical`) (CSS only) | none |
| `<ruter-icon>` | `name`, `label`, `size` | none |
| `<ruter-dropdown-menu>` | `open`, `size`, `side`, `align`, `side-offset`, `align-offset` | `ruter:open-change`, `ruter:open-change-complete`, `ruter:dropdown-menu-toggle`, `ruter:dropdown-menu-select` |
| `<ruter-pills>` | `size`, `variant` (CSS only) | none |
| `<ruter-toggle-group>` | `size`; with toggle-button items `value`, `multiple`, `orientation` (`horizontal` \| `vertical`), `disabled`, `loop-focus`; `.value` | `ruter:value-change` |
| `<ruter-select>` | `size`, `variant`, `shape` (CSS only) | native `change` |
| `<ruter-card>` | `variant`, `size`, `orientation` (CSS only) | none |

`size` (`sm` \| `md` \| `lg`, default `md`) gives every control one of three shared fixed heights:
28, 36 and 44px (`--ruter-control-sm`, `-md`, `-lg`). It also sets the text size and inline padding, so
a button, pills, a select and a toggle group of one size line up in a row. On `<ruter-map>` it sizes
the map buttons; on `<ruter-dropdown-menu>` the items in its content (size its trigger on the trigger's own element).

`variant` picks the button style: `primary` (filled), `outline` (a border on a white `--ruter-surface` fill,
which hover tints), `ghost` (no fill until hover) or `muted` (a sunken fill). `<ruter-button>` takes all four, plus `surface` (white with a 2px border and a
shadow, the look of `<ruter-map>`'s lock button), and defaults to `primary`; `<ruter-pills>` and `<ruter-select>`
take `outline` (default), `ghost` and `muted`, since a row of filled pills would leave nothing to show the
selected one. Selected pills are filled with the accent in every variant. Outline pills and selects have no fill.

`color` (`accent` \| `neutral` \| `danger`) on `<ruter-button>` and `<ruter-badge>` picks the hue the variant is
drawn in, so the two combine freely (`variant="outline" color="accent"` is a green outline). Without it a primary
button and every badge use the accent and the other button variants are neutral; `neutral` only changes a
primary button, to an ink fill.

`shape` sets the corners of a `<ruter-button>` or `<ruter-select>`: `rounded` (default, `--ruter-radius`) for
everyday actions and forms, or `pill` (fully rounded ends) for marketing calls to action, as on ruter.dk.
`square` makes a button as wide as it is tall, for an icon on its own (a circle with `shape="pill"`); give it a
name with the icon's `label` or the button's `aria-label`. `inset` (bare for all sides, or any of `top`, `bottom`,
`start`, `end`) pulls a ghost button out by its padding, so its content lines up with the text around it.

The map controls are ruter-ui elements, not MapLibre's, so every site gets the same ones: a native
`<button>` with a `<ruter-icon>` in a `<ruter-button variant="outline" square>` with a shadow, at the map's `size`. Place them
in `<ruter-map-controls>` areas in the map's corners; a `<ruter-button-group>` joins several (zoom in and out), and an area
takes any other content too, a logo say. An app's own outline `<ruter-button>` in an area (on its own, in a group, or as a
`<ruter-dropdown-menu>`'s trigger) looks like the controls: the shadow, the accent when `aria-pressed` or `aria-expanded`
is `true`, and a grey icon when disabled. Every control with a button has `data-disabled` while it is disabled, and a
toggle `data-pressed` while it is on. The globe, terrain and fullscreen controls are toggles, as Base UI's: a reflected
`pressed` is their state, sets how they start when written in the markup (`<ruter-map-globe pressed>`), applies at once
when set from code, and follows every change; `.toggle()` flips one. Before a click or `.toggle()` changes it, the
control fires a cancelable `ruter:pressed-change { pressed, reason }` (`reason` `"trigger-press"` or
`"imperative-action"`); `preventDefault()` keeps it as it is, and setting `pressed` yourself fires nothing. Browsers
grant real full screen only in answer to a click, so `<ruter-map-fullscreen pressed>` in the markup starts with the map
covering the window (`data-fullscreen="pseudo"`). In full screen the theme keeps the map's controls, lock, legend and panels clear of a
phone's notch and home indicator, provided the page's viewport meta has `viewport-fit=cover`. The geolocate control fires `ruter:pressed-change` when a click or
`.trigger()` turns it on or off, but has no `pressed`: asking for the position without a click is what browsers
discourage. `<ruter-map-attribution>` has `data-open` / `data-closed`, and fires a cancelable
`ruter:open-change { open, reason: "trigger-press" }` before its button opens or shuts it.

`<ruter-map-button>` draws an app's own button (a filter panel, a points-of-interest toggle) the same way. Its
`panel` names a `<ruter-panel>` by id and makes it a detached trigger: a click toggles the panel (unless a `click`
listener calls `preventDefault()`), and `expanded` follows the panel however it opens or shuts, for every button that
names it:

```html
<ruter-map-button icon="funnel" label="Filtre" panel="filters"></ruter-map-button>
…
<ruter-panel id="filters" side="end">…</ruter-panel>
```

Without a panel, listen for `click` and set its `expanded` or `pressed`. Until a map
has a `<ruter-map-controls>` of its own, `controls="zoom compass geolocate fullscreen globe scale"` is a
shorthand for the common ones (default `zoom`). The map always shows a `<ruter-map-attribution>` bottom-right,
unless the app places one: the basemap's credits, then the map's `attribution` (default Dansk Cykelturisme).
Labels default by `lang` (da, en, de); `label` overrides them.

`gestures` keeps a map in the flow of a page from catching the wheel or a swipe meant for the page.
Without it, every MapLibre gesture is on. `gestures="locked"` is click-to-activate: the map starts
locked, with its gestures off and a scrim over it, so the page scrolls past; a click or tap on the map, or on
the lock button in its top-left corner, activates it, and the button locks it again. Wheeling or pinching over
the locked map makes the button pulse. `.lock()` / `.unlock()` do the same from code, `.isLocked` reads it, and
every change fires `ruter:map-lock-change { locked, reason }`, `reason` being `"trigger-press"` (the lock button),
`"outside-press"` (a click on the locked map around it) or `"imperative-action"` (`.lock()` / `.unlock()`). The button's label defaults by `lang`
(*Klik for at aktivere kortet* / *Kortet er aktivt*); `locked-text` and `unlocked-text` override it.
`gestures="cooperative"` is MapLibre's cooperative gestures: the page scrolls, Ctrl/⌘ + wheel zooms the map,
two fingers pan it, and MapLibre's hint says so in the page's language. Changing `gestures` at runtime tears
the old mode down first; an unknown value warns and falls back to the default.

`<ruter-badge>` is a label, not a control, so its sizes sit below the control heights: 22, 28 and 36px
(`lg` lines up with `md` controls). Its variants are `outline` (default, accent border and text), `primary`
(accent fill) and `muted`.

Full attribute docs are in each element's source header. `<ruter-map>` exposes `.map` (the
`maplibregl.Map`) and `.whenReady()`, so apps keep full MapLibre access for anything app-specific.
`min-zoom`, `max-zoom` and `max-bounds` (`west,south,east,north`) limit the view and follow attribute changes;
`preserve-drawing-buffer` keeps the canvas after each frame, so `window.print()` and `toDataURL()` see the map.
Any other `maplibregl.Map` option goes in `.mapOptions`, set before the element connects; the attributes win over it.

Overlays (`<ruter-taxonomy-layer>`, `<ruter-route-line>`) draw beneath the basemap labels, in DOM order,
and re-attach themselves whenever the basemap style changes. Their features fire `ruter:feature-click`
with a pointer cursor; the global `inert` attribute turns all pointer input off (while a route planner owns
map clicks, say) and leaves the canvas cursor alone.

`<ruter-taxonomy-layer interactive>` highlights the road under the pointer and selects one on click, from
zoom `interactive-min-zoom` (10) up, as a solid line over a soft glow (`--ruter-map-highlight`,
`--ruter-map-highlight-glow`). `selected` holds the selected road's feature id and reflects, so a deep link can be
rendered selected; `.select(id)` / `.clearSelection()` do it from code, and every change fires
`ruter:feature-select { id, feature, properties, lngLat, reason }` (`feature` and `lngLat` only from a click;
`reason` is `feature-press` for a click, `imperative-action` for the methods, `none` when the app writes `selected`).
`.filter` takes a MapLibre filter expression ANDed with `hide`, for filters `hide` can't express (an
`infrastruktur` code list, say); it is kept across style reloads and covers the hit area and highlight too.
`<ruter-route-line>` draws each feature in its own `color` property when it has one, so a route of one
LineString per edge draws in many colours; every `.data` assignment redraws.

`<ruter-node-network-layer>` draws a cycle node network from one GeoJSON FeatureCollection (`src` or
`.data`): Point features `{ kind: "node", id, ref, state }` (`id` the OSM node id, `ref` the number on the
sign) and LineString features `{ kind: "route", id, from, to, ref, length_m, state, oneway }`. The routes
are quiet lines at every zoom, beneath the basemap labels; proposed ones look the same. From
`node-min-zoom` (12) the nodes show as numbered circles, painted by the layer in the theme's font (no
basemap glyphs needed) and kept on top of everything, including overlays placed after the layer, since
they're what a rider clicks. A click within 3px of a node, or a tap within 22px (a 44 × 44px target),
fires `ruter:feature-click` with `kind: "node"`, the OSM `id` and the `ref`; the nearest node wins.
`selected` (space-separated OSM ids, reflects) draws those nodes in the accent at every zoom.
`.nodesInView()` lists the nodes a rider can see and click (none below `node-min-zoom`), by number, and
`ruter:nodes-in-view-change { nodes }` fires when that changes: enough for a keyboard "add a node by its
number". Tokens: `--ruter-node-line`, `--ruter-node-line-width`, `--ruter-node-radius`,
`--ruter-node-stroke-width`, `--ruter-node-fill`, `--ruter-node-stroke`, `--ruter-node-text` and their
`--ruter-node-selected-*` versions.

`<ruter-location-search>` is a place search with suggestions as you type: an ARIA 1.2 combobox (an
`input` part with `role="combobox"`) with a `listbox` popup. ArrowDown/ArrowUp open the list and move
through it (wrapping), Alt+ArrowDown opens it, Enter picks the active suggestion, Escape closes the list
and then clears the field; the focus stays in the field. Searches wait for a typing pause (`delay`,
250ms) and `min-length` (2) characters; a newer search aborts the older one. A polite `status` live region
says how many places were found, none, or that the search failed, and the `message` part shows the last two.
Labels default by `lang` (*Søg efter et sted* / *Search for a place* / *Ort suchen*); `label` and
`placeholder` override them. The geocoder is an adapter: `.geocoder = { search(query, { lang, signal,
bbox, limit }) }` resolving to `[{ id, label, detail, lngLat: [lng, lat], bbox? }]`. The default,
`photonGeocoder({ endpoint, countryCode })` (exported), asks [Photon](https://photon.komoot.io)
(OpenStreetMap) within `bbox` (Denmark by default) and keeps results in Denmark only. Picking a
suggestion fires `ruter:location-select { result }`; the element knows no map, so the app moves its own.

`<ruter-legend toggle>` is a filter: its toggles are a `role="group"` named by the heading, with one of them in
the tab order and the arrow keys, Home and End moving between them (looping unless `loop-focus="false"`), as Base UI's
ToggleGroup. A press fires a cancelable `ruter:value-change { value, reason }` (the keys that would be on) before
it applies, then `ruter:legend-change { keys, hidden }`. Toggles that are on, and their items, carry `data-pressed`.

`<ruter-panel>` is the panel over the map for what was clicked (a route, a road segment, a host):
a card at one side of the map, full height, on wider screens, and a bottom sheet on phones (under 640px),
as tall as its content up to `--ruter-panel-height`. It's `--ruter-panel-width` wide (`22rem`); set that on
a panel to give it its own width, a length or a percentage of the map, capped to fit the map. Its `header` and `footer` parts stay put while
`content` scrolls. It belongs inside `<ruter-map>` (a wrapper such as a `<turbo-frame>` in between is fine).
While it's open it sets the map's padding to the edge it covers, so `<ruter-route-line fit>`, `fitBounds`,
`flyTo` and `easeTo` centre in the part of the map that shows; setting the padding doesn't move the map.
The `open` attribute shows it, so a panel the server renders open works without JavaScript;
`.show()` / `.hide()` / `.toggle()` do it from code and every change fires `ruter:panel-toggle { open }`.
A `close` part button closes it, as does Escape (unless focus is in a text field outside it), and on
phones a swipe down on its header (past 30% of its height, or a flick; `data-swiping` and
`--ruter-panel-swipe-y` while dragged). Before a change the user or a method asks for it fires a
cancelable `ruter:open-change { open, reason }` (`reason`: `close-press`, `escape-key`, `swipe`,
`imperative-action`); `preventDefault()` keeps it as it is. Setting `open` yourself fires none.
It has `data-open` or `data-closed`, `data-starting-style` for its first frame open and
`data-ending-style` while it closes, shown and usable until its transitions end; then
`ruter:open-change-complete { open }` fires. The theme's slide uses these, so closing animates too.
It is a non-modal dialog named by its `title` part and described by its `description` part, inert while
closed, and a close button with no text gets an `aria-label` by `lang` (*Luk* / *Close* / *Schließen*).
Opening focuses its `[autofocus]` element if it has one and otherwise leaves focus where it is.
That behaviour lives in a shared base class, `RuterPopup` (`src/elements/ruter-popup.js`), for the
popovers to come: it opens and closes (with the events and state attributes above), labels, handles
Escape (newest popup first), sets initial focus and returns focus, and each element places itself. The theme's shared popup styles (surface, header, title, close,
content, footer) are `:is(ruter-panel)` lists a new popup joins.

```html
<ruter-panel open>
  <div data-part="header">
    <h2 data-part="title">Vestkystruten</h2>
    <button type="button" data-part="close"><ruter-icon name="x"></ruter-icon></button>
  </div>
  <div data-part="content">…</div>
  <div data-part="footer">…</div>
</ruter-panel>
```

### Page components

These enhance markup the server renders, so templates keep full control of the HTML,
and most of it works before (or without) JavaScript.

```html
<!-- Native <details>, one open at a time (add multiple for independent items). Links to #tip-faerger open that entry. -->
<ruter-accordion>
  <details data-part="item" id="tip-faerger">
    <summary data-part="trigger"><h3 data-part="header">Kan jeg tage cyklen med på færgen?</h3><span data-part="marker" aria-hidden="true"></span></summary>
    <div data-part="content">…</div>
  </details>
</ruter-accordion>

<!-- A popover dropdown menu, positioned with CSS anchor positioning (JS fallback for older browsers) -->
<!-- The trigger is any element marked data-part="trigger", styled however you like: here a ghost <ruter-button>. -->
<ruter-dropdown-menu>
  <ruter-button variant="ghost">
    <button type="button" data-part="trigger">Ruter <ruter-icon data-part="icon" name="chevron-down"></ruter-icon></button>
  </ruter-button>
  <div data-part="content">
    <a data-part="item" href="/ruter/national" aria-current="page"><span data-part="swatch" style="--ruter-swatch: #2a6ebb"></span>National Cykelrute</a>
  </div>
</ruter-dropdown-menu>

<!-- CSS only. Items can be links, buttons or <label>s wrapping a radio/checkbox. -->
<ruter-pills>
  <a data-part="item" href="#forberedelse">Forberedelse og planlægning</a>
</ruter-pills>

<!-- CSS only. Wraps one native <button> or <a>; icon parts are optional. -->
<ruter-button><button type="submit">Vis ruter</button></ruter-button>
<ruter-button variant="outline"><a href="/ruter/42/gpx"><svg data-part="icon" …></svg>Hent GPX</a></ruter-button>

<!-- CSS only. Wraps a native <select>; the theme draws the chevron. -->
<ruter-select>
  <select name="region"><option>Hele Danmark</option><option>Sjælland</option></select>
</ruter-select>

<!-- A UI icon in the text colour. Decorative unless it has a label. -->
<ruter-icon name="search"></ruter-icon>
<button><ruter-icon name="x" label="Luk"></ruter-icon></button>

<!-- CSS only. A static label; the icon part is optional. -->
<ruter-badge><img data-part="icon" src="/icons/cykelvaert.svg" alt="">God Cykelvært</ruter-badge>

<!-- CSS only. Parts after shadcn's Card; a link part makes the whole card clickable. -->
<ruter-card>
  <div data-part="media"><img src="/routes/42.jpg" alt=""></div>
  <div data-part="header">
    <h3 data-part="title"><a data-part="link" href="/ruter/42">Østersøruten</a></h3>
    <p data-part="description">National Cykelrute · 912 km</p>
  </div>
  <div data-part="footer"><a href="/ruter/42/gpx">Hent GPX →</a></div>
</ruter-card>

<ruter-toggle-group aria-label="Sprog">
  <form method="post" action="/language"><button data-part="item" name="language" value="da" aria-pressed="true">DA</button></form>
  <form method="post" action="/language"><button data-part="item" name="language" value="en" aria-pressed="false">EN</button></form>
</ruter-toggle-group>
```

`<ruter-accordion>` marks each item `data-open` or `data-closed` (and its trigger `data-panel-open`), with
`data-starting-style` / `data-ending-style` around the slide. Before a user opens or closes an item it fires a
cancelable `ruter:open-change { open, reason, item }` (`reason` is `trigger-press` or `hash`; without `multiple`,
the item that closes gets its own event, and cancelling either cancels both); after the slide,
`ruter:open-change-complete { open, item }`. `disabled` on the accordion or on one `<details>` stops the user
toggling it. A heading in the trigger (`<h3 data-part="header">`) stays a heading for screen readers: HTML allows
it in `<summary>`, and Chromium exposes it inside the disclosure button. Don't put `role="heading"` on the
`<summary>` itself.

Pills and toggle-group items are "on" when they carry `aria-current` (links), `aria-pressed="true"`
(toggle buttons), `aria-selected="true"` (tabs), `data-state="on"`, or wrap a checked input. The theme
reads the state your markup already has to declare for accessibility, so there's nothing extra to keep in sync.

`<ruter-toggle-group>` styles any of those without JavaScript. When every item is a `<button>` outside a form,
with no role other than `button`, the element also presses them, as Base UI's ToggleGroup does: one at a time (pressing the pressed one unpresses
it, leaving none) or, with `multiple`, independently. `value` holds the pressed items' values (an item's `value`
attribute, else `data-value`) space-separated and reflects; without it the items' `aria-pressed="true"` is the
initial value, so server-rendered state wins. A press fires a cancelable `ruter:value-change { value, reason }`
before it applies; writing `value` (attribute or `.value` array), or an item's `aria-pressed`, applies without one.
Items get `data-pressed` beside `aria-pressed` and `data-disabled` when disabled, the root `role="group"` (unless it
has a role), `data-orientation`, `data-multiple` and `data-disabled`. One item is in the tab order; the arrow
keys of the `orientation`, Home and End move focus without pressing, wrapping unless `loop-focus="false"`.
With links, radios, one form per option or tabs (`role="tab"` items, selected with `aria-selected`) it leaves the
items alone, so their state stays native, the server's or the app's. The theme fills each item that's on.

`<ruter-card>` takes `variant="surface|outline|muted"` (default `surface`: filled, bordered, a shadow),
`size="sm|md|lg"` (padding and title size, not a control height) and `orientation="horizontal"` (media at
the start). The header lays out an optional `icon` (dot, icon or thumbnail) before the title and an
`action` after it. A `link` part stretches over the card, so the card is one link with one accessible name;
other links and buttons inside stay clickable above it.

`<ruter-dropdown-menu>` with links among its items is a disclosure (a button plus a list of links), not an ARIA
`menu`: that fits site navigation and keeps links behaving as links. When no item is a link it's a menu of actions:
the content gets `role="menu"`, items `role="menuitem"` and the trigger `aria-haspopup="menu"`. Items with
`data-close-on-click="false"` keep it open, and typing moves to the next item starting with what's typed. Before
it opens or closes it fires a cancelable `ruter:open-change` with `{ open, reason }`, as Base UI's Menu (a click
outside is the browser's own light dismiss, so that one can't be cancelled). Its trigger can be any element; one that isn't a `<button>` gets
`role="button"` and `tabindex="0"` and opens on Enter and Space, but a real button is still the better choice. Its content stays hidden until the element upgrades, so keep
the same links reachable elsewhere for no-JS visitors (a footer or the mobile menu). What's in the trigger, its icon
included, is the app's: to turn a caret while open, rotate it off the trigger's `aria-expanded="true"`, and off the
menu's `data-side` if it should follow a flip. The `chevron` part still works but is deprecated.

## The markup contract

Because primitives are unstyled, this is their public API. Changing it is a breaking change.

- **Parts:** `canvas`, and with `gestures="locked"` `lock`, `lock-icon`, `lock-label`, `lock-scrim` (map);
  `button`, `icon` (every map control, in a `<ruter-button>`); `user-location`, `accuracy` (geolocate,
  inside the map); `bar`, `label` (scale); `text` (attribution); `heading`, `list`, `item`, `toggle`, `swatch`, `label` (legend);
  `item`, `trigger`, `header`, `marker`, `content` (accordion); `header`, `title`, `description`, `close`, `content`, `footer` (panel); `trigger`, `content`, `item`, `swatch`,
  `separator`, and the deprecated `chevron` (dropdown menu); `item` (pills, toggle group); `icon` (badge, button); a native `<button>` or `<a>` child (button); a native `<select>` child (select);
  `media`, `header`, `icon`, `title`, `link`, `description`, `action`, `content`, `footer` (card); `svg` (icon);
  `label`, `field`, `icon`, `input`, `listbox`, `option`, `option-label`, `option-detail`, `message`, `status` (location search)
- **Size:** `size="sm|md|lg"` on `<ruter-map>`, `<ruter-button>`, `<ruter-dropdown-menu>` (its items), `<ruter-pills>`, `<ruter-toggle-group>`, `<ruter-select>`, `<ruter-location-search>`,
  `<ruter-badge>`, `<ruter-card>` (padding), `<ruter-icon>` (16, 20, 24px)
- **Variant:** `variant="primary|outline|ghost|muted|surface"` on `<ruter-button>`; `outline|ghost|muted` on `<ruter-pills>`, `<ruter-select>`;
  `outline|primary|muted` on `<ruter-badge>`; `surface|outline|muted` on `<ruter-card>`
- **Colour:** `color="accent|neutral|danger"` on `<ruter-button>`, `<ruter-badge>`
- **Shape:** `shape="rounded|pill"` on `<ruter-button>`, `<ruter-select>`; `square` and `inset="top bottom start end"` on `<ruter-button>`
- **Orientation:** `orientation="horizontal"` on `<ruter-card>`; `orientation="vertical"` on `<ruter-button-group>`;
  `orientation="horizontal|vertical"` on `<ruter-legend>`, `<ruter-toggle-group>`
- **State:** `open` on `<ruter-panel>`, `<ruter-dropdown-menu>`, `<ruter-map-attribution>`; `pressed` on `<ruter-map-globe>`,
  `<ruter-map-terrain>`, `<ruter-map-fullscreen>`; `value`, `multiple`, `disabled`, `loop-focus` on `<ruter-toggle-group>`;
  `keys`, `loop-focus` on `<ruter-legend>`; `disabled` on `<ruter-accordion>` and on its `<details>` items;
  `selected` on `<ruter-taxonomy-layer>`, and MapLibre feature-state `hover` / `selected` on its source;
  `selected` on `<ruter-node-network-layer>`
- **State attributes (set by the elements, after Base UI's):** `data-open` / `data-closed`, with `data-starting-style`
  on the first frame of opening and `data-ending-style` while closing (panel, dropdown content, accordion items;
  `data-open` / `data-closed` alone on attribution); `data-popup-open` (dropdown trigger, `<ruter-map-button>` while
  expanded); `data-panel-open` (accordion triggers); `data-pressed` (map toggles while on, the map's `lock` button,
  legend items and toggles, toggle-group items); `data-disabled` (map controls, dropdown trigger and items, accordion,
  its items and triggers, toggle group and its items); `data-highlighted` (the focused dropdown item); `data-side` /
  `data-align` (dropdown menu and content: where it last opened, after any flip); `data-orientation` (legend, toggle group); `data-multiple` (toggle group);
  `data-swiping` and `--ruter-panel-swipe-y` (a panel's bottom sheet while dragged, and springing from the drag)
- **Older state hooks (kept):** `data-state="locked|unlocked"` on `<ruter-map gestures="locked">`, with `aria-pressed` and
  `data-pulse` on its `lock` button; `data-fullscreen="native|pseudo"` on `<ruter-map>`; `data-generated` on the
  `<ruter-map-controls>` the map draws; `data-state` on map controls: `north|rotated` (compass),
  `off|locating|active|background|error|unavailable` (geolocate), `on|off` (fullscreen), `on|off|unavailable`
  (terrain, globe), `open|closed` (attribution), with `aria-pressed` / `aria-expanded` on their buttons;
  `data-state="on|off"`, `aria-pressed`, `data-kind="step|width|category"`, `data-dashed`, `data-key` (legend);
  `data-state="targeted"` on an accordion item just linked to, and `aria-disabled` on a disabled item's trigger;
  `data-state="open|closed"` on `<ruter-dropdown-menu>`; `data-state="idle|loading|open|empty|error"` on
  `<ruter-location-search>`, with `aria-selected` and `data-highlighted` on its active option; `aria-current` / `aria-pressed` / `aria-selected` /
  `data-state="on"` / `:checked` (pills, toggle group)
- **Icon names:** the names in `dist/icons.json`. Removing or renaming one is a breaking change.
- **Side:** `side="start|end"` on `<ruter-panel>`; `side`, `align`, `side-offset`, `align-offset` (and the deprecated
  `placement`) on `<ruter-dropdown-menu>`
- **Per-item values:** `--ruter-icon-size`, `--ruter-icon-stroke`, `--ruter-swatch`, `--ruter-swatch-width`, `--ruter-card-media-width`, `--ruter-card-media-ratio`, `--ruter-panel-width`
- **Events:** `ruter:map-ready`, `ruter:map-lock-change`, `ruter:map-fullscreen-change`, `ruter:geolocate`,
  `ruter:geolocate-error`, `ruter:feature-click`, `ruter:feature-select`, `ruter:legend-change`, `ruter:accordion-toggle`,
  `ruter:dropdown-menu-toggle`, `ruter:dropdown-menu-select`, `ruter:panel-toggle`, `ruter:nodes-in-view-change`,
  `ruter:location-select`; and, after Base UI's, the cancelable
  `ruter:open-change { open, reason }` (panel, dropdown menu, accordion, attribution), `ruter:value-change { value, reason }`
  (legend, toggle group) and `ruter:pressed-change { pressed, reason }` (map toggles, geolocate), plus
  `ruter:open-change-complete { open }` once an open or close has finished animating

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

/* 3. Add your own layer */
@layer app { … }
```

Tokens are named by role (`--ruter-accent`, `--ruter-surface`, `--ruter-route-color`), not by colour.
`--ruter-accent-strong` (fills under white text, accent-coloured text) and `--ruter-accent-soft` (hover
tints) are worked out from `--ruter-accent` in OKLCH, so setting the accent alone re-colours every
control; the strong shade stays dark enough for white text (5:1 or better). `--ruter-danger` (destructive
actions) gets `--ruter-danger-strong` and `--ruter-danger-soft` the same way. Set the accent on `:root`:
the shades are computed there, so an accent set on a nested element doesn't reach them. Set either
shade yourself to override it.
Set `--ruter-control-sm`, `--ruter-control-md` and `--ruter-control-lg` to change the three control
heights everywhere at once; use them for an app's own buttons and inputs so they line up with ruter controls.
Set `--ruter-scroll-offset` to the height of a sticky header, so linked-to accordion entries aren't hidden under it.
Map colours are read from CSS custom properties at runtime, so map theming is pure CSS too:
`--ruter-route-color`, `--ruter-route-casing`, `--ruter-route-width`, `--ruter-map-font`, the node network's
`--ruter-node-*`, the road highlight
`--ruter-map-highlight`, `--ruter-map-highlight-glow` and their `-width`s, and per-entry
data overrides `--ruter-suitability-<key>`, `--ruter-surface-<key>`, `--ruter-transport-<key>`.
`--ruter-map-scrim` tints a locked map and `--ruter-map-hint-scrim` sits behind the cooperative gestures hint.
Components re-read tokens when a `class`, `style`, `data-theme` or `lang` attribute changes above
them; call `refreshTheme()` after other kinds of theme switches.

**MapLibre's CSS** is imported by `ruter.css` into the `ruter.vendor` layer. Don't also load
`maplibre-gl.css` with a separate `<link>`: unlayered, it would override the theme's map chrome.
The map controls don't use MapLibre's control CSS; a MapLibre control an app adds with `map.addControl()`
keeps MapLibre's own look.

## Using it

ruter-ui never imports MapLibre. Load it as your app already does and hand it over:

```js
import * as maplibregl from "maplibre-gl"
import { configure } from "ruter-ui"
configure({ maplibregl })
```

A global `maplibregl` (UMD script tag) also works without `configure()`.

### Releases and vendoring

When `main` gets a `package.json` version that has no tag yet (e.g. `v0.15.0`),
`.github/workflows/release.yml` builds `dist/`, attaches it to a GitHub release as `ruter-ui-<version>.tgz`
and tags that commit.

Changes land with a note under `## Unreleased` in `CHANGELOG.md`; to release them:

```sh
npm run release -- minor    # or patch, major, or an exact X.Y.Z; add --dry-run to preview
```

That branches `release/<version>` from `origin/main`, bumps `package.json` and the lockfile, renames
`## Unreleased` to the version, builds, runs the unit tests and opens the release PR. Squash-merging the
PR releases it. If the release fails, re-run the workflow, or run it from the Actions tab.

There's no registry package: an app vendors a pinned release into its own repo, so upgrades are
reviewable diffs and deploys never depend on a CDN. Keep `dist/` together: `ruter.css` loads
`maplibre-gl.css` and `fonts/` by relative path, which fingerprinting asset pipelines rewrite.

```html
<link rel="stylesheet" href="/assets/ruter-ui/ruter.css">
<script type="module" src="/assets/ruter-ui/ruter-ui.js"></script>
```

If the app's own CSS uses cascade layers, declare the order before loading anything, with `ruter`
where the theme should sit, e.g. `@layer reset, ruter, components, utilities;`.

### Server-side data

`dist/taxonomy.json` is plain JSON, so the server can read the same labels and colours for
server-rendered text (e.g. a segment's suitability in a detail view).

### Icons

`<ruter-icon name="…">` draws one of the shared UI icons inline, stroked in `currentColor`. It is 1em by
default, so it follows the text it sits in; `size="sm|md|lg"` pins it to 16, 20 or 24px. Without a
`label` it is `aria-hidden`; with one it becomes `role="img"` with that name, for icon-only buttons.

The icons are copied from [Lucide](https://lucide.dev) into `icons/`, so neither app depends on Lucide.
The build bundles them into `ruter-ui.js` (about 6 KB for 49 icons), so nothing is fetched and
fingerprinting asset pipelines don't matter. `dist/icons/<name>.svg` has the same icons one file each,
for inlining on the server where a page must work without JavaScript, and `dist/icons.json` lists the names.

To add an icon, find it on lucide.dev, add its name to `icons/lucide.json` and run `npm run import:icons`.
That fetches the pinned `lucide-static` release once with `npm pack` and copies just the listed icons
and Lucide's licence. Bumping `version` re-imports every listed icon; review the diff, since Lucide
redraws icons now and then. Icons of our own can sit in `icons/` too, drawn the same way: a 24×24
`viewBox`, strokes only, no fills or colours.

Lucide is ISC licensed, and its icons that came from Feather are MIT. Both only ask that the notice
stays with the copies: `icons/LICENSE` ships as `dist/icons/LICENSE`, each SVG keeps Lucide's licence
comment, and `ruter-ui.js` carries a short notice.

### Symbols

`dist/symbols/` holds the map and listing symbols drawn for ruter.dk (in Illustrator, by the designer):
POIs (`NRUT-*`), facilities (`pill_*`, `bubble_*`), route types (`RDK-*`, `NRUT-star_*`),
certifications (`cykelvaert*`) and landmarks (`icons/*`). They keep their own colours, so use them as `<img>`.

A symbol's path is the icon value the ruter.dk database stores (`NRUT-c5.svg`, `icons/nyhavn.svg`),
so an app serves the folder and resolves a symbol as `${base}/${value}`. That makes file names public
API: renaming or removing one is a breaking change. `dist/symbols.json` maps each path to its `group`,
`viewBox`, `width` and `height`, for admin pickers and server-side sizing.

The designer exports into ruter.dk's `static/widget_app/images/`; copy changes over with

```sh
npm run import:symbols -- ../ruter2.0_widget/static/widget_app/images
```

which picks the symbols out of that folder and runs them through SVGO (`scripts/import-symbols.mjs`).
SVGO moves Illustrator's shared `.cls-1`-style classes onto the shapes, so symbols inlined on one page
can't restyle each other. It leaves path data alone: rewriting it visibly moved edges on some symbols.

## Development

```sh
npm install
npm run dev     # builds, watches, serves http://localhost:5180/demo/
npm run build   # dist/
npm test        # unit tests, then browser tests
```

Tests run on every pull request (`.github/workflows/test.yml`):

- `tests/unit/`: `taxonomy.js` with Node's test runner (`npm run test:unit`).
- `tests/e2e/`: Playwright in Chromium (`npm run test:e2e`; first run `npx playwright install chromium`).
  `docs.spec.js` loads every docs page offline and checks that each component is defined and nothing
  fails to load; the other specs test dropdown menu, accordion, legend, panel and map gestures behaviour on a blank
  fixture page (`mount(page, html, { maplibre: true })` loads MapLibre first, for maps).

`demo/` is a docs site laid out like shadcn/ui's: a sidebar with Getting started (Introduction, Theming, Symbols)
and one page per component, A–Z, with the map and what goes in it (Legend, Panel, Route Line, Taxonomy Layer)
grouped under Map. Each page shows live previews with their markup
under a "Code" toggle (captured before the components upgrade), an API table, and an event log.

- `demo/docs.js` and `demo/docs.css`: the shell. Add a page by adding it to the `nav` list in `docs.js`.
- Map pages use the road-taxonomy tile server and a sample route (`demo/sample-route.geojson`).

### GitHub Pages

The docs site is published at [danskcykelturisme.github.io/ruter-ui](https://danskcykelturisme.github.io/ruter-ui/).
`.github/workflows/pages.yml` publishes it on every push to `main`, via `npm run build:pages`
(`scripts/build-pages.mjs` assembles `_site/`). It needs Settings → Pages → Source set to "GitHub Actions",
and the Pages domain allowed by the Protomaps key and the tile server.

The published site leaves out Kontrapunkt Miki (fonts and map glyphs): text falls back to the system
font and map labels to the basemap's.

## Not done yet

- Tested against MapLibre 6.20 only, though the peer range starts at 4.7.
- An overlay added after the map has loaded draws on top, not at its DOM position.
- No `<ruter-layer-switcher>` or `<ruter-tabs>` yet.
