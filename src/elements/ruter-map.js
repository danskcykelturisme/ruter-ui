import { LitElement, html, nothing } from "lit"
import { getMaplibre } from "../maplibre.js"
import { langFor, t } from "../taxonomy.js"
import { onThemeChange, readToken } from "../theme.js"

const CARTO_STYLE = {
  version: 8,
  sources: {
    carto: {
      type: "raster",
      tiles: [
        "https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png",
        "https://b.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png"
      ],
      tileSize: 256,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &amp; <a href="https://carto.com/attributions">CARTO</a>'
    }
  },
  layers: [{ id: "basemap", type: "raster", source: "carto" }]
}

// gestures="…": what each mode turns on. A mode is a set of features, so a
// future hybrid (e.g. "locked-cooperative": locked until clicked, then
// cooperative) is one more entry here.
//   lock         click-to-activate: gestures off and a lock button until the user unlocks
//   cooperative  MapLibre's cooperative gestures (while not locked)
const GESTURE_MODES = {
  default: {},
  locked: { lock: true },
  cooperative: { cooperative: true }
}

// MapLibre's own locale keys for the cooperative gestures hint.
const COOPERATIVE_LOCALE = {
  "CooperativeGesturesHandler.WindowsHelpText": {
    da: "Brug Ctrl + scroll for at zoome på kortet",
    en: "Use Ctrl + scroll to zoom the map",
    de: "Strg + Scrollen zum Zoomen der Karte"
  },
  "CooperativeGesturesHandler.MacHelpText": {
    da: "Brug ⌘ + scroll for at zoome på kortet",
    en: "Use ⌘ + scroll to zoom the map",
    de: "⌘ + Scrollen zum Zoomen der Karte"
  },
  "CooperativeGesturesHandler.MobileHelpText": {
    da: "Brug to fingre til at flytte kortet",
    en: "Use two fingers to move the map",
    de: "Mit zwei Fingern die Karte bewegen"
  }
}

function cooperativeLocale(lang) {
  return Object.fromEntries(Object.entries(COOPERATIVE_LOCALE).map(([key, labels]) => [key, t(labels, lang)]))
}

// The lock's default labels, by language (see `locked-text` / `unlocked-text`).
const LOCK_LABELS = {
  locked: { da: "Klik for at aktivere kortet", en: "Click to activate the map", de: "Klicken, um die Karte zu aktivieren" },
  unlocked: { da: "Kortet er aktivt", en: "Map is active", de: "Karte ist aktiv" }
}

// Every MapLibre gesture the lock turns off. Only the ones that were on are
// turned back on, so an app that disabled e.g. dragRotate keeps it off.
const LOCK_HANDLERS = [
  "scrollZoom",
  "boxZoom",
  "dragRotate",
  "dragPan",
  "keyboard",
  "doubleClickZoom",
  "touchZoomRotate",
  "touchPitch"
]

// controls="…": the shorthand's names and the controls each one stands for.
// zoom is the zoom-in / zoom-out pair, in one group.
const SHORTHAND = {
  zoom: html`<ruter-button-group orientation="vertical"><ruter-map-zoom-in></ruter-map-zoom-in><ruter-map-zoom-out></ruter-map-zoom-out></ruter-button-group>`,
  compass: html`<ruter-map-compass></ruter-map-compass>`,
  geolocate: html`<ruter-map-geolocate></ruter-map-geolocate>`,
  fullscreen: html`<ruter-map-fullscreen></ruter-map-fullscreen>`,
  globe: html`<ruter-map-globe></ruter-map-globe>`
}

// Elements whose arrival or departure changes what the map draws itself
const OWN_CONTROLS = new Set(["ruter-map-controls", "ruter-map-attribution"])

function parseLngLat(value, fallback) {
  const parts = String(value ?? "").split(",").map(Number)
  return parts.length === 2 && parts.every(Number.isFinite) ? parts : fallback
}

// max-bounds="west,south,east,north" -> [[west, south], [east, north]]; absent -> null
function parseBounds(value) {
  if (value == null || value === "") return null
  const parts = String(value).split(",").map(Number)
  if (parts.length === 4 && parts.every(Number.isFinite)) return [parts.slice(0, 2), parts.slice(2)]
  console.warn(`ruter-map: max-bounds="${value}" is not "west,south,east,north"; ignoring it`)
  return null
}

/**
 * <ruter-map> — a MapLibre map with the shared basemap and controls.
 *
 * Unstyled: it renders one child, [data-part="canvas"], for MapLibre. Overlay
 * elements inside it (<ruter-taxonomy-layer>, <ruter-route-line>) attach
 * themselves, drawn under the basemap labels in DOM order.
 *
 * Controls are our own elements, not MapLibre's: <ruter-map-zoom-in>,
 * <ruter-map-zoom-out>, <ruter-map-compass>, <ruter-map-geolocate>,
 * <ruter-map-fullscreen>, <ruter-map-scale>, <ruter-map-attribution>,
 * <ruter-map-terrain>, <ruter-map-globe> and <ruter-map-button> for an app's
 * own. Each is a <ruter-button variant="outline" square>. An app places them
 * in corner areas; a <ruter-button-group> joins several:
 *
 *   <ruter-map>
 *     <ruter-map-controls position="top-right">
 *       <ruter-button-group orientation="vertical"><ruter-map-zoom-in></ruter-map-zoom-in><ruter-map-zoom-out></ruter-map-zoom-out></ruter-button-group>
 *       <ruter-map-fullscreen></ruter-map-fullscreen>
 *     </ruter-map-controls>
 *   </ruter-map>
 *
 * <ruter-map-controls position="top-left|top-right|bottom-left|bottom-right">
 * is CSS only (default top-right) and may hold any content, a logo say.
 * Until the app places a <ruter-map-controls> of its own, the map draws the
 * ones `controls` lists, marked data-generated. It always draws an
 * attribution in the bottom-right corner, unless the app places its own
 * <ruter-map-attribution>.
 *
 * Attributes
 *   center         "lng,lat"                      default "10.4,56.1" (Denmark)
 *   zoom           number                         default 6.5
 *   min-zoom       number                         default MapLibre's
 *   max-zoom       number                         default MapLibre's
 *   max-bounds     "west,south,east,north": the map can't be panned outside them
 *                  e.g. "6,53.5,16,58.5" (Denmark)              default none
 *   preserve-drawing-buffer
 *                  keep the canvas after each frame, so window.print() and
 *                  canvas.toDataURL() see the map (slower; read at creation only)
 *   basemap        protomaps | carto | none | <style URL>
 *                  default: protomaps when protomaps-key is set, else carto
 *   protomaps-key  Protomaps API key
 *   flavor         Protomaps flavour              default "light"
 *   glyphs         glyph URL template; with --ruter-map-font, labels use that font
 *   controls       shorthand, space-separated: zoom compass geolocate fullscreen globe
 *                  in a top-right area, scale bottom-left   default "zoom"
 *                  Ignored once the app places a <ruter-map-controls> itself.
 *   attribution    the map's own credit (HTML) in <ruter-map-attribution>,
 *                  after the basemap's       default Dansk Cykelturisme
 *   gestures       how the map takes wheel, drag and touch input (see below)
 *                  absent: MapLibre's default, every gesture on
 *                  locked: click to activate; the map starts locked
 *                  cooperative: the page scrolls; Ctrl/⌘ + wheel zooms, two fingers pan
 *   locked-text    (gestures="locked") the lock button's label while locked
 *                  default by lang: "Klik for at aktivere kortet" / "Click to activate the map"
 *   unlocked-text  (gestures="locked") its label once active    default "Kortet er aktivt" / "Map is active"
 *   lang           (inherited) language for the basemap labels, the lock button and the cooperative hint
 *
 * Properties / methods
 *   .map           the maplibregl.Map (after ruter:map-ready)
 *   .mapOptions    extra maplibregl.Map options, read once when the map is
 *                  created (set it before the element connects). The
 *                  attributes above win over it; container, style and
 *                  attributionControl are the element's own. Change
 *                  min-zoom, max-zoom and max-bounds at runtime by attribute.
 *   .whenReady()   promise resolving to the map once its style has loaded
 *   .gestures      reflects the `gestures` attribute
 *   .isLocked      true while gestures="locked" and the map not yet activated
 *   .lock()        lock again       (gestures="locked" only; otherwise a no-op)
 *   .unlock()      activate the map (gestures="locked" only; otherwise a no-op)
 *
 * Events
 *   ruter:map-ready        { map }
 *   ruter:map-lock-change  { locked, reason }   gestures="locked": on every lock / unlock, by the user
 *                          or a method, after the change. reason: "trigger-press" (the lock button),
 *                          "outside-press" (a click or tap on the locked map, outside the button),
 *                          "imperative-action" (.lock() / .unlock())
 *
 * Gestures
 *   Both modes are for maps in the flow of a page, so the page scrolls past
 *   the map. Changing `gestures` at runtime tears the old mode down fully
 *   (button removed, gestures restored, cooperative gestures off) before the
 *   new one starts; gestures="locked" always starts locked. Unknown values
 *   warn and fall back to the default.
 *
 *   gestures="cooperative" is MapLibre's cooperative gestures: the wheel and
 *   one finger scroll the page, Ctrl/⌘ + wheel zooms, two fingers pan, and
 *   MapLibre's hint (.maplibregl-cooperative-gesture-screen, styled by the
 *   theme) says so in the page's language.
 *
 *   gestures="locked": while locked, MapLibre's gestures (wheel and pinch zoom,
 *   drag pan, double-click and box zoom, rotate, keyboard) are off and a
 *   scrim covers the map, so wheel and one-finger touch scroll the page as
 *   usual. Clicking or tapping the scrim, or the lock button, activates the
 *   map; the button locks it again. The map's controls stay usable throughout.
 *
 *     <ruter-map gestures="locked" data-state="locked|unlocked">
 *       <div data-part="canvas">…</div>
 *       <div data-part="lock-scrim"></div>
 *       <button type="button" data-part="lock" aria-pressed="false|true" [data-pressed] [data-pulse]>
 *         <ruter-icon data-part="lock-icon" name="lock|lock-open"></ruter-icon>
 *         <span data-part="lock-label">Klik for at aktivere kortet</span>
 *       </button>
 *     </ruter-map>
 *
 *   aria-pressed="true" means the map is active; data-pressed mirrors it. data-pulse is set on the
 *   button for as long as its CSS animations run (at most one frame without
 *   any), when the user wheels or pinches over the locked map: a hint to
 *   click. Token: --ruter-map-scrim.
 */
export class RuterMap extends LitElement {
  static properties = {
    center: { type: String },
    zoom: { type: Number },
    basemap: { type: String },
    protomapsKey: { type: String, attribute: "protomaps-key" },
    flavor: { type: String },
    glyphs: { type: String },
    controls: { type: String },
    attribution: { type: String },
    minZoom: { type: Number, attribute: "min-zoom" },
    maxZoom: { type: Number, attribute: "max-zoom" },
    maxBounds: { type: String, attribute: "max-bounds" },
    preserveDrawingBuffer: { type: Boolean, attribute: "preserve-drawing-buffer" },
    gestures: { type: String, reflect: true },
    lockedText: { type: String, attribute: "locked-text" },
    unlockedText: { type: String, attribute: "unlocked-text" }
  }

  #overlays = new Set()
  #ready
  #resolveReady
  #styleToken = 0
  #styleLang = null
  #unsubscribeTheme
  #mode = GESTURE_MODES.default
  #unlocked = false
  #suspended = new Set()
  #pulsing = false
  #controls = new Set()
  #styleLoaded = false
  #childObserver = null

  constructor() {
    super()
    this.zoom = 6.5
    this.flavor = "light"
    this.controls = "zoom"
    this.map = null
    // No default for .mapOptions: one set before the element upgrades stays put.
    this.#ready = new Promise((resolve) => (this.#resolveReady = resolve))
  }

  createRenderRoot() {
    return this
  }

  render() {
    return html`${this.#renderControls()}${this.#renderLock()}`
  }

  // The areas `controls` asks for, while the app places none of its own, and
  // the attribution, unless the app places its own.
  #renderControls() {
    const own = (selector) => [...this.querySelectorAll(selector)].some((el) => !el.closest("[data-generated]"))
    const names = own(":scope > ruter-map-controls")
      ? []
      : (this.controls || "").split(/\s+/).filter(Boolean)
    for (const name of names) {
      if (name !== "scale" && !Object.hasOwn(SHORTHAND, name)) console.warn(`ruter-map: unknown control "${name}" in controls`)
    }
    const top = names.filter((name) => Object.hasOwn(SHORTHAND, name)).map((name) => SHORTHAND[name])
    return html`
      ${top.length
        ? html`<ruter-map-controls position="top-right" data-generated>${top}</ruter-map-controls>`
        : nothing}
      ${names.includes("scale")
        ? html`<ruter-map-controls position="bottom-left" data-generated><ruter-map-scale></ruter-map-scale></ruter-map-controls>`
        : nothing}
      ${own("ruter-map-attribution")
        ? nothing
        : html`<ruter-map-controls position="bottom-right" data-generated><ruter-map-attribution></ruter-map-attribution></ruter-map-controls>`}
    `
  }

  #renderLock() {
    if (!this.#mode.lock) return nothing
    const unlocked = this.#unlocked
    const label = unlocked
      ? this.unlockedText || t(LOCK_LABELS.unlocked, langFor(this))
      : this.lockedText || t(LOCK_LABELS.locked, langFor(this))
    return html`
      <div data-part="lock-scrim" @click=${this.#onScrimClick}></div>
      <button
        type="button"
        data-part="lock"
        aria-pressed=${unlocked ? "true" : "false"}
        ?data-pressed=${unlocked}
        title=${label}
        @click=${this.#onLockClick}
      >
        <ruter-icon data-part="lock-icon" name=${unlocked ? "lock-open" : "lock"}></ruter-icon>
        <span data-part="lock-label">${label}</span>
      </button>
    `
  }

  whenReady() {
    return this.#ready
  }

  get isLocked() {
    return !!this.#mode.lock && !this.#unlocked
  }

  lock() {
    this.#lock(true, "imperative-action")
  }

  unlock() {
    this.#lock(false, "imperative-action")
  }

  #lock(locked, reason) {
    if (!this.#mode.lock || this.#unlocked !== locked) return
    this.#setUnlocked(!locked, reason)
  }

  connectedCallback() {
    super.connectedCallback()
    this.#unsubscribeTheme = onThemeChange(() => this.refreshTheme())
    // Passive: while locked, wheel and touch must keep scrolling the page.
    this.addEventListener("wheel", this.#onWheel, { passive: true })
    this.addEventListener("touchstart", this.#onTouchStart, { passive: true })
    // An app's own control areas or attribution replace the ones the map draws
    this.#childObserver = new MutationObserver((records) => {
      const relevant = (nodes) => [...nodes].some((n) => OWN_CONTROLS.has(n.localName) || n.querySelector?.("ruter-map-attribution"))
      if (records.some((r) => relevant(r.addedNodes) || relevant(r.removedNodes))) this.requestUpdate()
    })
    this.#childObserver.observe(this, { childList: true, subtree: true })
    if (!this.map) this.#create()
  }

  disconnectedCallback() {
    super.disconnectedCallback()
    this.#unsubscribeTheme?.()
    this.removeEventListener("wheel", this.#onWheel)
    this.removeEventListener("touchstart", this.#onTouchStart)
    this.#childObserver?.disconnect()
    this.#childObserver = null
    // A move (e.g. Turbo permanent elements) reconnects in the same task; only tear down on a real removal.
    queueMicrotask(() => {
      if (this.isConnected || !this.map) return
      for (const control of this.#controls) control.unbindMap()
      this.#styleLoaded = false
      this.map.remove()
      this.map = null
      this.#suspended.clear()
      this.querySelector(':scope > [data-part="canvas"]')?.remove()
    })
  }

  willUpdate(changed) {
    if (!changed.has("gestures")) return
    const name = this.gestures || "default"
    if (!Object.hasOwn(GESTURE_MODES, name)) {
      console.warn(`ruter-map: unknown gestures="${this.gestures}"; using the default`)
    }
    const mode = GESTURE_MODES[name] ?? GESTURE_MODES.default
    if (mode === this.#mode) return
    // Tear the old mode down completely, then start the new one (locked, if it locks).
    this.#mode = GESTURE_MODES.default
    this.#unlocked = false
    this.#syncGestures()
    this.#mode = mode
    this.#syncGestures()
  }

  updated(changed) {
    if (changed.has("attribution")) for (const control of this.#controls) control.requestUpdate()
    if (!this.map) return
    // Bounds and zoom limits before the view, so a new center/zoom lands inside them.
    if (changed.has("minZoom")) this.map.setMinZoom(this.minZoom ?? null)
    if (changed.has("maxZoom")) this.map.setMaxZoom(this.maxZoom ?? null)
    if (changed.has("maxBounds")) this.map.setMaxBounds(parseBounds(this.maxBounds))
    if (changed.has("center") || changed.has("zoom")) {
      this.map.jumpTo({ center: parseLngLat(this.center, this.map.getCenter().toArray()), zoom: this.zoom })
    }
    if (["basemap", "protomapsKey", "flavor", "glyphs"].some((k) => changed.has(k))) {
      this.#loadStyle()
    }
  }

  // Controls register themselves; the map hands each one the maplibregl.Map.
  registerControl(control) {
    this.#controls.add(control)
    if (this.map) control.bindMap(this.map, this.#styleLoaded)
  }

  unregisterControl(control) {
    this.#controls.delete(control)
    control.unbindMap()
  }

  // Overlays register themselves; the map (re)attaches them on every style load.
  registerOverlay(overlay) {
    this.#overlays.add(overlay)
    if (this.map?.isStyleLoaded()) this.#attachOverlays()
  }

  unregisterOverlay(overlay) {
    this.#overlays.delete(overlay)
    if (this.map) overlay.detach(this.map)
  }

  // First symbol layer: overlays go beneath it so basemap labels stay readable.
  labelAnchor() {
    return this.map?.getStyle()?.layers?.find((l) => l.type === "symbol")?.id
  }

  // Re-read theme tokens and the label language (also called automatically on
  // class / style / data-theme / lang changes above the map).
  refreshTheme() {
    if (this.map && this.#styleLang && this.#styleLang !== langFor(this)) this.#loadStyle()
    for (const overlay of this.#overlays) overlay.applyTheme?.(this.map)
    for (const control of this.#controls) control.requestUpdate() // labels follow lang
    if (this.#mode.lock) this.requestUpdate() // the lock label follows lang
    this.#localiseCooperativeHint()
  }

  #setUnlocked(unlocked, reason) {
    this.#unlocked = unlocked
    this.#syncGestures()
    this.requestUpdate()
    this.dispatchEvent(new CustomEvent("ruter:map-lock-change", { bubbles: true, detail: { locked: !unlocked, reason } }))
  }

  // data-state and MapLibre's handlers follow the mode and the lock; called
  // again once the map exists. Idempotent.
  #syncGestures() {
    if (this.#mode.lock) this.dataset.state = this.#unlocked ? "unlocked" : "locked"
    else if (this.dataset.state === "locked" || this.dataset.state === "unlocked") delete this.dataset.state

    const map = this.map
    if (!map) return

    const cooperative = !!this.#mode.cooperative && !this.isLocked
    if (cooperative !== map.cooperativeGestures.isEnabled()) {
      if (cooperative) {
        map.cooperativeGestures.enable()
        this.#localiseCooperativeHint()
      } else {
        map.cooperativeGestures.disable()
      }
    }

    if (this.isLocked) {
      for (const name of LOCK_HANDLERS) {
        const handler = map[name]
        if (handler?.isEnabled() && !this.#suspended.has(name)) {
          handler.disable()
          this.#suspended.add(name)
        }
      }
    } else {
      for (const name of this.#suspended) map[name]?.enable()
      this.#suspended.clear()
    }
  }

  // MapLibre reads its hint from the map's locale once, when cooperative
  // gestures are enabled; this keeps it in step with lang afterwards.
  #localiseCooperativeHint() {
    const screen = this.map?.cooperativeGestures.isEnabled()
      ? this.querySelector(".maplibregl-cooperative-gesture-screen")
      : null
    if (!screen) return
    const locale = cooperativeLocale(langFor(this))
    const mac = navigator.userAgent.includes("Mac") // as MapLibre picks its bypass key
    const desktop = screen.querySelector(".maplibregl-desktop-message")
    const mobile = screen.querySelector(".maplibregl-mobile-message")
    if (desktop) {
      desktop.textContent = locale[`CooperativeGesturesHandler.${mac ? "MacHelpText" : "WindowsHelpText"}`]
    }
    if (mobile) mobile.textContent = locale["CooperativeGesturesHandler.MobileHelpText"]
  }

  #onLockClick = () => this.#lock(this.#unlocked, "trigger-press")

  #onScrimClick = () => this.#lock(false, "outside-press")

  #onWheel = (event) => {
    if (this.isLocked && event.target.closest?.('[data-part="lock-scrim"], [data-part="canvas"]')) this.#pulse()
  }

  // One finger scrolls the page (or taps to unlock); two or more is an attempt to zoom.
  #onTouchStart = (event) => {
    if (this.isLocked && event.touches.length > 1) this.#pulse()
  }

  // Sets data-pulse on the lock button until the theme's animations on it end.
  // Wheel events come in bursts, so a running pulse isn't restarted.
  #pulse() {
    const button = this.querySelector(':scope > [data-part="lock"]')
    if (!button || this.#pulsing) return
    this.#pulsing = true
    button.toggleAttribute("data-pulse", true)
    requestAnimationFrame(() => {
      const running = button.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => {}))
      Promise.all(running).then(() => {
        button.removeAttribute("data-pulse")
        this.#pulsing = false
      })
    })
  }

  async #create() {
    const canvas = document.createElement("div")
    canvas.dataset.part = "canvas"
    this.prepend(canvas)

    const token = ++this.#styleToken
    const style = await this.#buildStyle()
    if (token !== this.#styleToken || !this.isConnected) return

    // Resolved after the first await, so apps can configure() right after importing ruter-ui.
    const maplibregl = getMaplibre()
    const map = new maplibregl.Map(this.#options(canvas, style))
    this.map = map
    this.#syncGestures()

    for (const control of this.#controls) control.bindMap(map, false)

    map.on("style.load", () => {
      this.#styleLoaded = true
      this.#attachOverlays()
      // One control's failure mustn't keep the others from their new style
      for (const control of this.#controls) {
        try {
          control.notifyStyleLoaded()
        } catch (error) {
          console.error(error)
        }
      }
    })
    map.once("load", () => {
      this.#resolveReady(map)
      this.dispatchEvent(new CustomEvent("ruter:map-ready", { bubbles: true, detail: { map } }))
    })
  }

  // .mapOptions, then the attributes, then what the element needs to own.
  #options(container, style) {
    const options = { ...this.mapOptions }
    if (this.minZoom != null) options.minZoom = this.minZoom
    if (this.maxZoom != null) options.maxZoom = this.maxZoom
    const bounds = parseBounds(this.maxBounds)
    if (bounds) options.maxBounds = bounds
    if (this.preserveDrawingBuffer) {
      // MapLibre 5+ reads canvasContextAttributes; 4.x the top-level option.
      options.canvasContextAttributes = { ...options.canvasContextAttributes, preserveDrawingBuffer: true }
      options.preserveDrawingBuffer = true
    }
    return {
      ...options,
      container,
      style,
      center: parseLngLat(this.center, options.center ?? [10.4, 56.1]),
      zoom: this.zoom,
      attributionControl: false,
      locale: { ...cooperativeLocale(langFor(this)), ...options.locale }
    }
  }

  async #loadStyle() {
    const token = ++this.#styleToken
    const style = await this.#buildStyle()
    if (token !== this.#styleToken || !this.map) return
    // diff: false forces a full reload, so style.load fires and overlays re-attach.
    this.map.setStyle(style, { diff: false })
  }

  async #buildStyle() {
    const basemap = this.basemap || (this.protomapsKey ? "protomaps" : "carto")
    if (basemap === "carto") return structuredClone(CARTO_STYLE)
    if (basemap === "none") return { version: 8, sources: {}, layers: [] }

    this.#styleLang = langFor(this)
    const url =
      basemap === "protomaps"
        ? `https://api.protomaps.com/styles/v5/${this.flavor}/${langFor(this)}.json?key=${this.protomapsKey}`
        : basemap

    try {
      const response = await fetch(url)
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      return this.#applyFont(await response.json())
    } catch (error) {
      console.warn(`ruter-map: basemap "${basemap}" failed (${error.message}); falling back to CARTO`)
      return structuredClone(CARTO_STYLE)
    }
  }

  // Swap label fonts for the theme's map font, when the app serves glyphs for it.
  #applyFont(style) {
    const font = readToken(this, "--ruter-map-font").replace(/^["']|["']$/g, "")
    if (!this.glyphs || !font) return style
    return {
      ...style,
      // MapLibre needs an absolute URL; keep the {fontstack}/{range} placeholders intact.
      glyphs: new URL(this.glyphs, document.baseURI).href.replace(/%7B/gi, "{").replace(/%7D/gi, "}"),
      layers: style.layers.map((layer) =>
        layer.layout?.["text-font"] ? { ...layer, layout: { ...layer.layout, "text-font": [font] } } : layer
      )
    }
  }

  #attachOverlays() {
    const ordered = [...this.#overlays].sort((a, b) =>
      a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1
    )
    for (const overlay of ordered) overlay.attach(this.map)
    // Then, in the same order, overlays that must stay on top raise their layers
    for (const overlay of ordered) overlay.afterAttach?.(this.map)
  }
}
