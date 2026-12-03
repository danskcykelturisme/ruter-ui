# Changelog

Versions follow semver. The markup contract (`data-part` names, state attributes,
`--ruter-*` custom properties, `ruter:*` events) and the keys in `taxonomy.json` are public
API: changing or removing any of them is a major version.

## Unreleased

- `<ruter-node-network-layer>`: a cycle node network (knudepunktsnetværk, Knotenpunktnetz) from one
  GeoJSON FeatureCollection (`src` or `.data`) of Point features `{ kind: "node", id, ref, state }` and
  LineString features `{ kind: "route", id, from, to, ref, length_m, state, oneway }`. Routes are quiet
  lines at every zoom, beneath the basemap labels, proposed ones like the others; from `node-min-zoom`
  (12) the nodes show as numbered circles the layer paints in the theme's font (no glyphs needed), on top
  of everything. A click within 3px or a tap within 22px of a node (a 44 × 44px target) fires
  `ruter:feature-click` with `kind: "node"`, `id` (the OSM node id) and `ref`; `lngLat` is the node's.
  `selected` (space-separated ids, reflects) draws those nodes in the accent at every zoom;
  `.selectedIds` reads it as an array. `.nodesInView()` lists the nodes in view by number, and
  `ruter:nodes-in-view-change { nodes }` fires when they change, so an app can add nodes from the
  keyboard. The `inert` attribute turns pointer input off. New tokens `--ruter-node-line`,
  `--ruter-node-line-width`, `--ruter-node-radius`, `--ruter-node-stroke-width`, `--ruter-node-fill`,
  `--ruter-node-stroke`, `--ruter-node-text`, `--ruter-node-selected-fill`,
  `--ruter-node-selected-stroke` and `--ruter-node-selected-text`.
- `<ruter-location-search>`: a place search with suggestions as you type, as an ARIA 1.2 combobox
  with a listbox popup (arrow keys, Alt+ArrowDown, Enter, Escape), a typing pause (`delay`), a minimum
  length (`min-length`), aborted stale searches and a polite live region for the result count, no
  results or an error. Labels by `lang` (da, en, de), overridden by `label` and `placeholder`; `size`
  as other controls. The geocoder is an adapter (`.geocoder`); the default, the new exported
  `photonGeocoder({ endpoint, countryCode })`, searches OpenStreetMap through Photon within `bbox`
  (Denmark by default) and keeps Danish results only. Picking a suggestion fires
  `ruter:location-select { result }` with `{ id, label, detail, lngLat, bbox? }`. Parts `label`,
  `field`, `icon`, `input`, `listbox`, `option`, `option-label`, `option-detail`, `message`, `status`;
  `data-state="idle|loading|open|empty|error"`.
- Icon `undo-2`.
- Overlays: an optional `afterAttach(map)` hook, which `<ruter-map>` calls on each overlay once all are
  attached, so an overlay can keep its layers on top.

## 0.15.0

- Theme: pressing a control shows, without moving it. Buttons (map controls and joined buttons in a
  `<ruter-button-group>` too), pills, toggle-group items, legend entries, dropdown menu items, the panel's close
  button and the map's lock button darken while held, by the new `--ruter-press-shade` (`rgb(0 0 0 / 0.1)`)
  over what they show: their hover look, or their on look for an item that's on. Before, a pressed control
  took its hover look, which under a mouse it already had, so a click didn't show.

## 0.14.0

- **Breaking:** less motion. Motion now runs only where something appears, disappears or moves (panels and the
  bottom sheet, the accordion, the dropdown's fade, map camera moves, the geolocate and lock pulses). Presses and
  selections change colour and nothing else, the same on every control, on the map or off it. Removed from 0.13.0:
  - The press scale: buttons, single map controls, pills, toggle-group items, the map's lock button, the
    panel's close button and linked cards no longer shrink while pressed; they keep their pressed colour. The
    `--ruter-press-scale` and `--ruter-press-duration` custom properties are gone.
  - `<ruter-toggle-group>`'s sliding highlight: the item that comes on fills at once, as it does without
    JavaScript. `data-indicator` is no longer set.
  - `<ruter-dropdown-menu>` content no longer grows out of its trigger; it only fades (0.15s). Its chevron flips
    at once.
  - A linked card no longer lifts or zooms its image on hover; its colour, border and shadow change over 0.15s.
- `<ruter-dropdown-menu>`: the open menu no longer shrinks and slides a few pixels with a `<ruter-button>`
  trigger while it's pressed and springs back (the press scale from 0.13.0). The content is now placed
  against the `<ruter-button>` around the trigger, whose box doesn't scale. Menus whose trigger isn't
  in a `<ruter-button>` are placed as before.
- `<ruter-map-zoom-in>`, `<ruter-map-zoom-out>`: a click while an earlier click's zoom is still running steps on
  from where that zoom is going, so quick clicks land on whole levels (10 → 12, not 10 → 11.6). MapLibre's
  `zoomIn()` added 1 to the zoom the map had reached so far.
- Theme, on touch screens:
  - Buttons, pills, toggle-group items, legend entries, the panel's close button and the map's lock button set
    `touch-action: manipulation` (no double-tap zoom on quick taps) and `user-select: none` (a long press doesn't
    select the label). The lock's scrim no longer flashes grey over the map when tapped on iOS.
  - A map in full screen keeps its controls, lock, legend and panels clear of the notch, rounded corners and
    home indicator (`env(safe-area-inset-*)`; needs `viewport-fit=cover` in the page's viewport meta).
  - A `<ruter-select>` is at least 16px on touch screens, so iOS no longer zooms into it on focus.
  - `<ruter-dropdown-menu>` content is at most 70% of the small viewport (`70svh`), so it ends above a phone's
    browser toolbars, and scrolling past its end no longer scrolls the page.

## 0.13.0

- `<ruter-panel>`: the bottom sheet moves like a physical sheet. Let go, it carries on at the finger's
  speed on a spring (critically damped, Apple's sheet response) instead of a fixed 0.3s transition, so
  there's no lurch when a slow drag is released. Whether it closes is decided by where the throw would
  come to rest, not by a 30% line or a flick speed: past half its height it closes, so a long drag
  thrown back up stays open. Caught while it moves (opening, closing, springing) it stops under the
  finger rather than jumping, and caught on its way out it opens again (reason `swipe`). Pulled up, it
  resists, lifting at most 40px. On phones it no longer fades as it slides. `data-swiping` now also
  covers the spring after the drag, and `--ruter-panel-swipe-y` can be negative.
- Theme: controls show a press. Buttons, pills, toggle group items, single map controls, the map's lock
  button and the panel's close button shrink a little (`--ruter-press-scale`, 0.97, over
  `--ruter-press-duration`, 0.1s) and take their hover look while pressed; linked cards give half as
  much; dropdown menu items, legend toggles and accordion triggers take their hover look. Joined buttons
  in a `<ruter-button-group>` don't shrink.
- Theme: hover looks apply only where there's a pointer that hovers (`@media (hover: hover)`), so a tap
  on a touch screen no longer leaves a control tinted, or a card lifted with its image zoomed.
- `ruter-ui.js` listens for `touchstart` (passively, doing nothing), which iOS Safari needs before it
  shows `:active`.
- `<ruter-toggle-group>`: the highlight slides to the item that comes on instead of jumping, whatever the items
  (buttons, radios, tabs, links that change it in place). While exactly one item is on and the group isn't
  `multiple`, the element draws one highlight on the track under that item and sets `data-indicator` on the root;
  the item's text turns as the highlight arrives, and the highlight gives a little while its item is pressed.
  Without JavaScript, or with several on, each item is filled on its own as before. With links, radios, forms or
  tabs the element still leaves the items' state alone.
- `<ruter-dropdown-menu>`: the theme grows the menu out of its trigger as it fades in, and back into it as it
  fades out (scaled from 0.96, from the corner or edge by the trigger, by `data-side` and `data-align`), over 0.15s
  rather than a 0.12s fade.
- `<ruter-map-compass>`: the needle no longer has a 0.1s transition. It is turned on every frame of the map, so
  the transition only made it trail the map, and spin the long way round as the bearing passed south.
- `<ruter-map gestures="locked">`: the lock button pulses once (0.45s) when the locked map is wheeled or pinched,
  not three times.
- Theme: a linked card's hover changes (colour, shadow, lift, image zoom) all run 0.2s on one curve; the image's
  zoom no longer trails the lift.
- Theme: with `prefers-reduced-motion: reduce`, things fade and change colour as usual and only stop moving.
  Panels, bottom sheets too, fade in and out in place instead of snapping; the dropdown menu fades without
  growing; the toggle group's highlight jumps. Before, every transition in the components was turned off.
  `<ruter-panel>` and `<ruter-dropdown-menu>` now wait for that fade before `ruter:open-change-complete` and,
  for the panel, before going inert.
- Theme: the map's attribution (open) and scale bar have a frosted backing (`backdrop-filter: blur`), so the map
  doesn't run into their small text; with `prefers-reduced-transparency: reduce` the backing is solid.

## 0.12.1

- `<ruter-dropdown-menu>`: `align="end"` or `align="center"` no longer right-aligns or centres the text in
  the content. `align` is also HTML's old presentational attribute, so browsers turned it into `text-align`
  on the menu, which its content inherited; items kept `text-align: start`, but headings, paragraphs and
  wrapped labels followed the alignment (since 0.11.0, when `align` replaced `placement`). The menu now
  inherits `text-align` from where it sits, as any element does.

## 0.12.0

- Icons: `settings-2` (two sliders, for a filter or settings button).

## 0.11.1

- `<ruter-toggle-group>`: a group of tabs (`<button role="tab">` items, selected with `aria-selected`) is left
  alone, as links, radios and forms are. Since 0.11.0 the element pressed them too, so a tab got
  `aria-pressed`, which has no place on a tab, and the theme showed the pressed tab and the selected one both
  on once the app moved the selection itself (arrow keys, or from code); it also moved the tab stop to the
  first tab. Only `<button>`s outside a form whose role, if any, is `button` are pressed now.

## 0.11.0

- `<ruter-dropdown-menu>`: the content can open from any side of the trigger, with any alignment,
  using Base UI's Menu.Positioner names. `side` is `top`, `right`, `bottom` (default), `left`,
  `inline-start` or `inline-end`; `align` is `start` (default), `center` or `end`; `side-offset` and
  `align-offset` take pixels (the gap stays 6px by default). The content still flips to the other side,
  or the other alignment, when it would overflow, and the script fallback for browsers without CSS
  anchor positioning handles every combination. Defaults are unchanged, so existing menus don't move.
  `placement` still works as the old name for `align`, used when `align` is absent. The element also
  has `side` and `align` properties.
- `<ruter-dropdown-menu>`: `data-side` and `data-align` on the menu and its content say where the
  content last opened, after any flip, as Base UI's do (`side` and `align` until it first opens), so
  app CSS can follow it. They're set before the first paint.
- Deprecated, still working: the `chevron` part of `<ruter-dropdown-menu>`. What's in the trigger,
  its icon included, is the app's: put a `<ruter-icon name="chevron-down">` there and rotate it off the
  trigger's `aria-expanded="true"` (and `data-side`, if it should follow a flip). It goes in the next
  major.
- `<ruter-legend toggle>`: toggling the last item that is on off leaves every item off, as
  `ruter:legend-change` already said (`keys: []`); it used to turn them all back on. `keys=""` now
  means none is on, and only a missing `keys` means all are.
- `<ruter-dropdown-menu>` follows Base UI's Menu conventions, all additions:
  - `ruter:open-change` `{ open, reason }` fires before it opens or closes and is cancelable: `preventDefault()`
    keeps it as it is. `reason` is `trigger-press`, `list-navigation` (arrow keys on the trigger), `item-press`,
    `escape-key`, `focus-out`, `outside-press`, `imperative-action` (`show()`, `hide()`, `toggle()`) or `none`.
    The browser's own light dismiss (a click outside, Escape while focus is outside the menu, a click on a trigger
    that isn't a `<button>`) can't be stopped, so those arrive with `cancelable: false`.
  - `ruter:open-change-complete` `{ open }` fires once the open or close animation has finished.
  - An `open` attribute and a settable `.open` property: it reflects the state, and setting it opens or closes the
    menu without a `ruter:open-change`.
  - State attributes: `data-open` / `data-closed`, `data-starting-style` /
    `data-ending-style` on the content; `data-popup-open` and `data-disabled` on the trigger; `data-highlighted`
    (mirroring focus) and `data-disabled` on items. `data-state` and `aria-expanded` stay as they were.
  - The theme fades the content in and out (0.12s; none with reduced motion) and tints the `data-highlighted` item.
    The popover closes at once and stays on screen through `display` / `overlay` `allow-discrete` transitions, so
    an app's own exit animation on `[data-ending-style]` needs those too.
  - Typeahead: typing moves to the next enabled item whose text (or `data-label`) starts with what was typed.
  - `data-close-on-click="false"` on an item keeps the menu open when it's chosen.
  - When no item is a link it's an ARIA menu: the content gets `role="menu"`, items `role="menuitem"`, separators
    `role="separator"` (unless they have a role) and the trigger `aria-haspopup="menu"`. With links it stays a
    disclosure, as before.
  - `placement` is deprecated in favour of `align`; it keeps working.
  - Arrow keys in a nested menu no longer also move focus in the menu around it.
- `<ruter-panel>` (and `RuterPopup`, for the popovers to come) follows Base UI's popup conventions.
  Additions only; `ruter:panel-toggle`, `open`, the parts and the methods work as before.
  - `ruter:open-change { open, reason }` fires before a change the user or a method asks for, and is
    cancelable: `preventDefault()` keeps the panel as it is. `reason` is `close-press`, `escape-key`,
    `swipe` or `imperative-action` (`show()`, `hide()`, `toggle()`). Setting `open` yourself fires none.
  - `ruter:open-change-complete { open }` fires once the open or close animation has ended.
  - State attributes: `data-open` / `data-closed`, `data-starting-style` for the first frame open, and
    `data-ending-style` while it closes. Closing now keeps the panel shown and usable until its
    transitions end (at once with `prefers-reduced-motion: reduce`), then makes it inert; opening
    again mid-close cancels the close. The theme's slide-in uses them, so closing slides out too.
  - Opening by a method or the user focuses the panel's `[autofocus]` element, if it has one; otherwise
    focus stays where it is, as before.
  - A `description` part describes the dialog (`aria-describedby`).
  - On phones, drag the bottom sheet down by its header to close it: past 30% of its height, or a
    flick. `data-swiping` and `--ruter-panel-swipe-y` are set while it's dragged; the header gets
    `touch-action: none`, and the content scrolls as before.
- Map controls: state attributes on every control with a button, as Base UI's: `data-disabled` while its button is
  disabled, and `data-pressed` on a toggle while it is on (globe, terrain, fullscreen, geolocate while locating, active
  or background, `<ruter-map-button pressed="true">`). `data-state` stays as it was.
- `<ruter-map-globe>`, `<ruter-map-terrain>`, `<ruter-map-fullscreen>`: a Toggle API, as Base UI's. A reflected
  `pressed` is the state: written in the markup it sets how the control starts (`<ruter-map-globe pressed>` starts as a
  globe once the style has loaded, `<ruter-map-terrain pressed>` with terrain on), set from code it applies at once,
  and it follows every change (the button, `.toggle()`, the app's own `map.setTerrain()`, Escape). Before a click or
  `.toggle()` changes it, the control fires `ruter:pressed-change { pressed, reason }`, cancelable, with `reason`
  `"trigger-press"` or `"imperative-action"`; setting `pressed` fires nothing. `<ruter-map-terrain>` gains `.toggle()`.
  Since browsers grant real full screen only in answer to a user gesture, `<ruter-map-fullscreen pressed>` in the
  markup starts with the map covering the window (`data-fullscreen="pseudo"`) instead of asking and being refused;
  set later, it asks and falls back to pseudo. `ruter:map-fullscreen-change` fires as before.
- `<ruter-map-geolocate>`: `ruter:pressed-change { pressed, reason }`, cancelable, before a click or `.trigger()` turns
  it on or off. Following the position again (background to active) stays pressed and fires none. There is no
  `pressed` attribute: its state is more than on and off, and asking for the position without a click is what
  browsers discourage.
- `<ruter-map-attribution>`: `data-open` / `data-closed`, a cancelable `ruter:open-change { open, reason: "trigger-press" }`
  before its button opens or shuts it, and `ruter:open-change-complete { open }` after every change. Setting `open`
  fires no `ruter:open-change`. `data-state="open|closed"` stays, but is superseded by `data-open` / `data-closed`.
- `<ruter-map>`: `ruter:map-lock-change` carries a `reason`: `"trigger-press"` for the lock button, `"outside-press"` for
  a click or tap on the locked map around it, `"imperative-action"` for `.lock()` / `.unlock()`. The lock button also
  has `data-pressed` while the map is active, mirroring `aria-pressed`.
- `<ruter-map-button panel="id">` is a detached trigger, as Base UI's: when `panel` names a `<ruter-panel>` (any
  element with `show()`, `hide()`, `toggle()` and `open`), a click toggles it, unless a `click` listener calls
  `preventDefault()`, and `expanded` follows the panel however it opens or shuts (`ruter:panel-toggle`, and
  `ruter:open-change-complete` where a panel fires it). Several buttons may name one panel. The button has
  `data-popup-open` while `expanded="true"`. Setting `expanded` yourself still works.
- `<ruter-accordion>`, in line with Base UI's Accordion: items carry `data-open` or `data-closed`,
  `data-starting-style` on the first frame of opening and `data-ending-style` while closing; triggers carry
  `data-panel-open`. `ruter:open-change { open, reason, item }` fires before a user opens or closes an item
  and is cancelable: `reason` is `trigger-press` (a click, Enter or Space on the trigger) or `hash` (a link to
  the item). Without `multiple`, opening an item that closes the open one fires an event for each, and
  cancelling either cancels both. It isn't fired when the app sets `open` itself.
  `ruter:open-change-complete { open, item }` follows once the slide has finished. `ruter:accordion-toggle`
  is unchanged.
- `<ruter-accordion disabled>` stops the user opening or closing any item; `disabled` on one `<details>`
  does it for that item. Disabled triggers get `data-disabled` and `aria-disabled="true"` and stay focusable;
  items and the accordion get `data-disabled`. The theme greys a disabled trigger.
- `<ruter-accordion>`: a heading inside the trigger is the new `header` part (Base UI's `Accordion.Header`),
  styled as the trigger's own text. It stays a heading in Chromium's accessibility tree, inside the disclosure.
- `<ruter-legend toggle>`, in line with Base UI's ToggleGroup: the list is a `role="group"` named by the heading
  (an unheaded list gets `aria-label`), and only one toggle is in the tab order; the arrow keys move between
  toggles, Home and End jump to the ends, and focus loops unless `loop-focus="false"`.
  `ruter:value-change { value, reason: "trigger-press" }` fires before a press applies, with the keys that would
  be on, and is cancelable; `ruter:legend-change` is unchanged. Toggles that are on and their items carry
  `data-pressed`; the legend carries `data-orientation`. Toggle items get `role="none"`.
- `<ruter-taxonomy-layer>`: `ruter:feature-select` has a `reason`: `feature-press` for a click,
  `imperative-action` for `.select()` / `.clearSelection()`, `none` when the app writes `selected`. Clicking the
  road that is already selected no longer leaves its click details behind for the next selection made in code.
- `<ruter-toggle-group>` is now a registered element with optional behaviour after Base UI's
  ToggleGroup. When every item is a `<button>` outside a form it presses them: one at a time
  (pressing the pressed one unpresses it, leaving none) or, with `multiple`, independently. New
  attributes `value` (the pressed items' values, space-separated; reflects, and `.value` is the array),
  `multiple`, `orientation` (`horizontal` | `vertical`, which also lays the track out in a column),
  `disabled` and `loop-focus` (`"false"` stops the arrow keys at the ends). Without `value`, the
  items' `aria-pressed="true"` is the initial value. A press fires the new cancelable
  `ruter:value-change { value, reason: "trigger-press" }` before it applies; writing `value` or an
  item's `aria-pressed` applies without it, so apps that flip `aria-pressed` themselves keep working.
  New state attributes: `data-pressed` and `data-disabled` on items; `data-orientation`,
  `data-multiple` and `data-disabled` on the root, which also gets `role="group"` unless it has a
  role. One item is in the tab order and the arrow keys, Home and End move focus. Groups of links,
  radios or forms are left as they were: CSS only. Flipping `aria-pressed` in app code for a group
  of toggle buttons is now unnecessary (deprecated in the docs, still supported).

## 0.10.0

- `<ruter-panel>`: each panel can have its own width. Set `--ruter-panel-width` on the panel
  (`style="--ruter-panel-width: 30rem"`, or a rule for a class) to any length or a percentage of the
  map; the theme's `22rem` stays the default. It's capped to fit the map, and the map's padding
  follows the panel's width, including when it changes while open. On phones the bottom sheet
  stays full width. `--ruter-panel-width` is now a per-item value in the markup contract.
- `<ruter-button variant="outline">` is filled with `--ruter-surface` (white), as shadcn/ui's outline
  button is, instead of see-through, so it reads the same on a tinted panel or over a map. Hover and
  `aria-expanded="true"` lay their tint (`--ruter-wash`, or the colour's soft shade with `color`) over
  the fill. The tint now switches rather than fading. An outline button on a tinted background (a muted
  card, the paper) now shows as a white block; use `variant="ghost"` where it should stay see-through.
  Outline `<ruter-pills>` and `<ruter-select>` are unchanged.
- `<ruter-map-controls>`: an app's own outline `<ruter-button>` in a corner area, on its own, in a
  `<ruter-button-group>` or as a `<ruter-dropdown-menu>`'s trigger, looks like the map's controls: their
  shadow (one per group), the accent tint and border when `aria-pressed` or `aria-expanded` is `true`,
  and a grey icon rather than fading when disabled. No app CSS needed. The map's own controls look
  exactly as before.
- `<ruter-map-geolocate>`: once the map is moved off the position (`data-state="background"`), the
  button drops the accent tint, colour and border as intended; the "on" rule used to win over it,
  so it stayed accent.

## 0.9.1

- `<ruter-dropdown-menu>`: the `chevron` part is our `chevron-down` icon, the same chevron as
  `<ruter-select>`'s, instead of a small CSS triangle. It's 1.25 × the trigger's text, like a
  button's icon, in the text colour, and still turns over while the menu is open. No markup
  changes. An app that drew its own caret on the part (with borders, say) should drop those
  rules, or clear the part's `mask` and `background`.
- Theme: in forced-colours mode (Windows high contrast) the masked icons (the dropdown and select
  chevrons, the accordion marker) are drawn in the forced text colour; before, they disappeared.

## 0.9.0

- `<ruter-map>`: `min-zoom`, `max-zoom` and `max-bounds="west,south,east,north"` limit the view, and
  follow attribute changes. `preserve-drawing-buffer` keeps the canvas after each frame, so
  `window.print()` and `canvas.toDataURL()` see the map; it sets MapLibre 5+'s
  `canvasContextAttributes.preserveDrawingBuffer` as well as 4.x's top-level option (5+ ignores the
  top-level one). `.mapOptions` passes any other `maplibregl.Map` option, read when the map is
  created; the attributes win over it, and `container`, `style` and `attributionControl` stay the
  element's own.
- `<ruter-taxonomy-layer interactive>`: hovering a road highlights it and clicking selects it, with a
  pointer cursor, from `interactive-min-zoom` (default 10) up. The highlight is MapLibre feature-state
  `hover` / `selected`, drawn as a solid line over a soft glow: new tokens `--ruter-map-highlight`
  (`#3b82f6`), `--ruter-map-highlight-width` (4), `--ruter-map-highlight-glow` (`#93c5fd` at 50%) and
  `--ruter-map-highlight-glow-width` (12).
- `<ruter-taxonomy-layer selected="…">`: the selected road's feature id, reflected, so a deep link can
  be rendered selected, with or without `interactive`. `.select(id)` and `.clearSelection()` do it from
  code (without moving the map). Each change after the first render fires
  `ruter:feature-select { id, feature, properties, lngLat, source }`; `feature`, `properties` and
  `lngLat` are `null` unless a click made it, `id` is `null` when cleared. The selection survives style
  reloads.
- `<ruter-taxonomy-layer>` `.filter`: a MapLibre filter expression ANDed with `hide`, for what `hide`
  can't express (an `infrastruktur` code list, say). Kept across style reloads and applied to the hit
  area and highlight too. Assigning the same array again re-applies it.
- `<ruter-taxonomy-layer>` roads get a 16px invisible hit area, so `ruter:feature-click` no longer needs
  a pixel-perfect click on a thin line.
- Overlays (`<ruter-taxonomy-layer>`, `<ruter-route-line>`) honour the global `inert` attribute: no
  pointer cursor, hover, selection or `ruter:feature-click`, for while an app owns map clicks. Leaving
  a feature now puts back the canvas cursor the overlay found (an app's `crosshair`, say) instead of
  clearing it.
- `<ruter-route-line>`: every `.data` assignment redraws, also of the same object changed in place, so
  recolouring a route of one LineString per edge (each with its own `color`) is one assignment. `fit`
  fits on each assignment; `.fitMap(options)` is now documented.

## 0.8.0

- **Breaking** `<ruter-dropdown-menu>`: the trigger is now any element marked `data-part="trigger"`, and
  the menu no longer styles it, as with shadcn's `DropdownMenuTrigger`. Style it by what it is: wrap
  a `<button data-part="trigger">` in a `<ruter-button>` (any `variant`, `color`, `size`, `shape`,
  `square`), or use a badge, an avatar or other element, which gets `role="button"`, `tabindex="0"`
  and opens on click, Enter or Space. `variant` on `<ruter-dropdown-menu>` is gone and `size` now
  sizes only the items. To keep the old look, wrap the trigger in
  `<ruter-button variant="ghost" shape="pill">` and give it the menu's `size`. The `chevron` part
  still works anywhere in the trigger. `aria-disabled="true"` on the trigger disables it.
- `<ruter-button>`: a button with `aria-expanded="true"` (an open dropdown menu's trigger, say)
  keeps its hover look.
- `<ruter-accordion>` and `<ruter-select>` draw our icons: the accordion's marker is `plus`, folding
  to a minus when open, and the select's arrow is `chevron-down`, both 1.25 × the text like a
  button's icon. Still CSS masks, so no markup changes and they show without JavaScript.
- `<ruter-select>` in right-to-left text keeps its text clear of the chevron.
- **Breaking** `<ruter-button>`: rounded corners (`--ruter-radius`) are now the default, and
  `shape="pill"` opts in to the fully rounded ends, which ruter.dk keeps for marketing calls to
  action. Add `shape="pill"` to buttons that should stay pills.
- **Breaking** `<ruter-select>`: rounded corners by default too, to sit beside buttons in a form;
  `shape="pill"` keeps the pill.
- `color="accent|neutral|danger"` on `<ruter-button>` and `<ruter-badge>`: the hue, separate from
  `variant`, the treatment. Without it nothing changes. `accent` gives outline, ghost and muted
  buttons accent text and borders; `neutral` gives a primary button an ink fill; `danger` is for
  destructive actions. New tokens `--ruter-danger`, `--ruter-danger-strong`, `--ruter-danger-soft`
  and `--ruter-on-danger`; the strong and soft shades are worked out from `--ruter-danger` as the
  accent's are.
- `<ruter-button variant="surface">`: white, a 2px border and a shadow, the look of
  `<ruter-map>`'s lock button, for an app's buttons over a map. The lock button reads the same
  values, so the two stay alike.
- `<ruter-button square>`: as wide as it is tall, for an icon on its own; a circle with
  `shape="pill"`.
- `<ruter-button inset>`: a negative margin the size of the padding (bare for all sides, or any of
  `top`, `bottom`, `start`, `end`), so a ghost button's content lines up with the text around it.
- `<ruter-panel>`: the panel over the map for what was clicked, shared by ruter.dk's route and POI
  sidebar and lab's road segment panel. Parts `header`, `title`, `close`, `content` (scrolls) and
  `footer`; `open` shows it (also server-rendered, without JavaScript) and `side="start|end"` picks
  its side. On phones (under 640px) it's a bottom sheet up to `--ruter-panel-height` (60%); wider,
  a full-height card `--ruter-panel-width` (22rem) wide. `.show()`, `.hide()`, `.toggle()`, `.open`
  and the event `ruter:panel-toggle { open }`. A close button or Escape closes it; it's a non-modal
  dialog named by its title, inert while closed, and returns focus to where it was on close.
  It belongs inside `<ruter-map>`, and while open sets the map's padding to the edge it covers, so
  fitting a route, `flyTo` and `easeTo` centre in the part of the map that shows (without moving
  the map). Its open/close, Escape, focus and labelling come from a shared base class,
  `RuterPopup`, for later popovers.
- Docs: the map components (Map, Legend, Panel, Route Line, Taxonomy Layer) are grouped under Map.
- **Breaking** `<ruter-accordion>`: one item open at a time is now the default, and `multiple` opts
  out (as in shadcn/Radix). `exclusive` is gone: drop it, and add `multiple` to accordions that
  had no `exclusive`.
- `<ruter-accordion>`: the content slides open and shut (0.2s, height only, off under
  `prefers-reduced-motion`), via `::details-content`; browsers without it still snap. The space
  below the content is now a `::after` on the `content` part instead of padding. Clicking a
  trigger no longer selects its text.
- Theme: hovering a locked `<ruter-map gestures="locked">` shows the lock button's hover styles
  (icon and label), since a click anywhere on it activates the map.
- `<ruter-map>`'s controls are now our own elements instead of MapLibre's, so ruter.dk and lab show
  the same ones: `<ruter-map-zoom-in>`, `<ruter-map-zoom-out>`, `<ruter-map-compass>`,
  `<ruter-map-geolocate>`, `<ruter-map-fullscreen>`, `<ruter-map-scale>`, `<ruter-map-attribution>`,
  `<ruter-map-terrain>`, `<ruter-map-globe>`, and `<ruter-map-button>` for an app's own button (a filter
  panel, a points-of-interest toggle; `pressed` / `expanded` / `panel`). Each draws a native `<button>`
  (`button` part) with a `<ruter-icon>` (`icon` part) in a `<ruter-button variant="outline" square>`
  on a white fill with a soft shadow, at the map's `size` (36px at md); pressed or expanded takes the
  accent, labelled by `lang` (da, en, de) or `label`.
  - Apps place them in `<ruter-map-controls position="top-left|top-right|bottom-left|bottom-right">`
    (CSS only), which may hold any content; a `<ruter-button-group>` joins several.
  - `controls` still works, as a shorthand for the areas the map draws itself (`data-generated`) until
    the app places its own: `zoom` (as before), `compass`, `geolocate`, `fullscreen`, `globe`, `scale`.
  - The attribution is `<ruter-map-attribution>`: the basemap's credits, then `attribution`. It starts
    shut, as before. The map draws one bottom-right unless the app places its own.
  - Geolocate follows the position until the map is moved (`data-state="off|locating|active|background|error|unavailable"`),
    draws `user-location` and `accuracy` parts on the map, and fires `ruter:geolocate` and `ruter:geolocate-error`.
  - Fullscreen covers the window where the browser has no element full screen (iPhone Safari):
    `data-fullscreen="native|pseudo"` on the map, `ruter:map-fullscreen-change { fullscreen }`.
  - Terrain needs elevation data: `source`, or `src` / `tiles` with `encoding`. Globe needs MapLibre 5.
  - The theme no
    longer styles MapLibre's own control CSS, so a MapLibre control an app adds keeps MapLibre's look.
- `<ruter-button-group>` (CSS only): joins buttons into one bar, or a column with
  `orientation="vertical"`, with one border between buttons and only the ends rounded. It holds
  `<ruter-button>`s or map controls; a group of surface buttons or map controls casts one shadow.
- Icons: `navigation-2` (the compass needle), `globe`, `locate-off`.
- Theme: the `gestures="locked"` lock label drops its grey outer ring; the white ring stays.
- Theme: a locked map's scrim now covers its controls and legend too, with the lock button on top.
  An open `<ruter-panel>` stays above it.

## 0.7.0

- `<ruter-map gestures="…">`, for maps in the flow of a page. Without it nothing changes.
  - `gestures="locked"`: click-to-activate. The map starts locked: MapLibre's gestures are off and a
    `lock-scrim` part covers the map, so wheel and one-finger touch scroll the page (touch is never
    blocked). A click or tap on the map, or the `lock` button (a `<button>` with `lock-icon`, a
    `<ruter-icon>` showing `lock` or `lock-open`, and `lock-label` parts and `aria-pressed`),
    activates it; the button locks it again. `data-state="locked|unlocked"`
    on the map, `data-pulse` on the button while it hints after a wheel or pinch over the locked map.
    `locked-text` / `unlocked-text` override the labels, which default by `lang` (da, en, de).
    `.lock()`, `.unlock()`, `.isLocked` and the event `ruter:map-lock-change { locked }`. Gestures the
    app had turned off stay off after unlocking. Several locked maps on one page work independently.
  - `gestures="cooperative"`: MapLibre's cooperative gestures (Ctrl/⌘ + wheel zooms, two fingers pan),
    with the hint in the page's language (da, en, de) and styled by the theme.
  - Changing `gestures` at runtime fully tears down the previous mode; unknown values warn and fall
    back to the default.
- Tokens: `--ruter-map-scrim`, `--ruter-map-hint-scrim`.
- Tests: map gestures, with MapLibre loaded in the fixture (`mount(…, { maplibre: true })`).

## 0.6.0

- `<ruter-button>`: CSS-only wrapper for one native `<button>` or `<a>`, with optional `icon` parts
  before or after the text. `size="sm|md|lg"` (the shared 28, 36 and 44px control heights) and
  `variant="primary|outline|ghost|muted"`, default `primary`. The primary fill is
  `--ruter-accent-strong`, so white text on it reaches 4.5:1. Links take `aria-disabled="true"`.
- `<ruter-icon name="…">`: the shared UI icons, drawn inline in `currentColor`. 1em by default,
  `size="sm|md|lg"` (16, 20, 24px), `label` for an accessible name (otherwise `aria-hidden`),
  part `svg`, tokens `--ruter-icon-size` and `--ruter-icon-stroke`. 44 icons copied from Lucide
  1.73.0 into `icons/` (lab's current set plus ruter.dk's map and route UI), bundled into
  `ruter-ui.js` and shipped as `dist/icons/<name>.svg` with `dist/icons.json` and Lucide's licence.
  `npm run import:icons` adds icons listed in `icons/lucide.json`. Docs page: Icon.
- Symbols: the ruter.dk map and listing symbols (75 SVGs: POIs, facilities, route types,
  certifications, landmarks) in `dist/symbols/`, at the paths the ruter.dk database stores, with
  `dist/symbols.json` listing each one's group and `viewBox`. Exported as `ruter-ui/symbols/*` and
  `ruter-ui/symbols.json`. `npm run import:symbols` refreshes them from ruter.dk through SVGO.
  Docs page: Symbols.
- `--ruter-accent-strong` and `--ruter-accent-soft` are now worked out from `--ruter-accent` (OKLCH
  relative colours), so a product that sets only the accent gets matching fills, hover tints and focus
  rings instead of the default greens. The defaults are unchanged (the soft tint shifts by one step,
  `#e9f2ee` to `#eaf2ed`). The strong shade's lightness is capped so white text on it stays at 5:1 or
  better. Browsers without relative colours keep the literal values.

## 0.5.0

- `<ruter-badge>`: CSS-only label with an optional `icon` part, for facilities and certifications
  (God Cykelvært, Luftpumpe). `size="sm|md|lg"` (22, 28, 36px) and `variant="outline|primary|muted"`,
  default `outline` in the accent colour.
- `<ruter-card>`: CSS-only card, with parts after shadcn's Card: `header`, `title`, `description`,
  `action`, `content` and `footer`, plus `media` (an image bled to the edges), `icon` (a dot, icon or
  thumbnail before the title) and `link` (stretches over the card, keeping other links and buttons
  clickable). `variant="surface|outline|muted"`, `size="sm|md|lg"` and `orientation="horizontal"`.
  Linked cards lift on hover and show the focus ring when the link has keyboard focus.
- Tokens: `--ruter-text-xl`, `--ruter-space-5`, `--ruter-radius-lg`, `--ruter-card-media-width` and
  `--ruter-card-media-ratio`.
- Tests: unit tests for `taxonomy.js`, Playwright tests for the docs site and the dropdown menu,
  accordion and legend, run on every pull request.

## 0.4.0

- Breaking: `<ruter-segmented>` is renamed `<ruter-toggle-group>`, after shadcn's Toggle Group. Markup,
  parts and states are unchanged; rename the element.
- Breaking: `<ruter-menu>` is renamed `<ruter-dropdown-menu>` (shadcn's Dropdown Menu): its
  `panel` part is now `content`, the `.panel` property `.content`, and the events
  `ruter:dropdown-menu-toggle` and `ruter:dropdown-menu-select`. `RuterMenu` is exported as
  `RuterDropdownMenu`.
- Control sizes: `size="sm|md|lg"` on `<ruter-pills>`, `<ruter-toggle-group>`, `<ruter-dropdown-menu>` and
  `<ruter-map>` (map buttons), default `md`. Each size is a fixed height from the new tokens
  `--ruter-control-sm` (28px), `--ruter-control-md` (36px) and `--ruter-control-lg` (44px), with
  matching text size and inline padding.
- Button variants: `variant="primary|outline|ghost|muted"` on `<ruter-dropdown-menu>` (default `ghost`) and
  `variant="outline|ghost|muted"` on `<ruter-pills>` and `<ruter-select>` (default `outline`). The dropdown-menu trigger now has a
  1px border (transparent unless outlined), so it keeps its height across variants.
- `<ruter-select>`: CSS-only wrapper for a native `<select>`, with `size` and
  `variant="outline|ghost|muted"` and the dropdown menu's chevron. Demo headers use it.
- Breaking: removed `--ruter-map-control-size`; map buttons follow `size` (md is 36px, was 38px).
  Set `--ruter-control-md` or use `size` instead.
- Demo: a shadcn-style docs site, one page per component (map components included) with a sidebar,
  live previews, generated code and API tables. Replaces `demo/components.html`. The demo's theme switch
  and `demo/lab-extension.css` are gone; Theming shows how to extend the theme instead.
- GitHub Pages workflow for the docs site, without the licensed Miki fonts and glyphs. Runs once the
  repository is public.
- Default controls changed to md: pills 36px (was ~34px), dropdown-menu trigger and items 36px (was ~32px and
  ~36px), toggle group 36px with 14px text (was ~31px with 12px text). Items no longer wrap their label.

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
