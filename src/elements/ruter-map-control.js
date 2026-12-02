import { LitElement, html, nothing } from "lit"
import { langFor, t } from "../taxonomy.js"

/**
 * Base class for the map controls (<ruter-map-zoom-in> and the rest). Each
 * one finds the nearest <ruter-map> and registers with it; the map hands it
 * the maplibregl.Map as soon as the map exists, and takes it back before the
 * map is removed. Controls draw their own markup (a native <button> with a
 * <ruter-icon>), never MapLibre's.
 *
 * Subclasses implement render(), and may implement:
 *   mapConnected(map)     the map exists: subscribe with this.listen()
 *   mapDisconnected(map)  the map is going: undo anything listen() doesn't
 *   styleLoaded(map)      a basemap style finished loading (first load and every reload)
 *
 * Every control takes `label`, which overrides its default label (by `lang`).
 *
 * State on every control's host (set by renderButton, beside each control's
 * own data-state):
 *   data-disabled  while its button is disabled
 *   data-pressed   while a toggle is on (mirrors aria-pressed where the button
 *                  has it; fullscreen has no aria-pressed, as its label changes)
 */
// The zoom each map is easing to after a zoom button click, as { from, to }.
const zoomTargets = new WeakMap()

// Zooms the map by `delta` levels over 300ms. A click during the zoom an
// earlier click started steps on from that zoom's target, not from the level
// the map has reached so far, so quick clicks land on whole steps (10 → 12,
// not 10 → 11.6). Shared by the zoom-in and zoom-out buttons.
export function zoomBy(map, delta) {
  const zoom = map.getZoom()
  const last = zoomTargets.get(map)
  const underway =
    last && map.isZooming() && zoom >= Math.min(last.from, last.to) && zoom <= Math.max(last.from, last.to)
  const from = underway ? last.to : zoom
  const to = Math.min(Math.max(from + delta, map.getMinZoom()), map.getMaxZoom())
  zoomTargets.set(map, { from: zoom, to })
  map.zoomTo(to, { duration: 300 })
}

export class RuterMapControl extends LitElement {
  static properties = {
    label: { type: String }
  }

  #mapEl = null
  #map = null
  #off = []

  constructor() {
    super()
    this.styleIsLoaded = false
  }

  createRenderRoot() {
    return this
  }

  async connectedCallback() {
    super.connectedCallback()
    await customElements.whenDefined("ruter-map")
    if (!this.isConnected || this.#mapEl) return
    this.#mapEl = this.closest("ruter-map")
    if (!this.#mapEl) {
      console.warn(`<${this.localName}> must be placed inside <ruter-map>`)
      return
    }
    this.#mapEl.registerControl(this)
  }

  disconnectedCallback() {
    super.disconnectedCallback()
    this.#mapEl?.unregisterControl(this)
    this.#mapEl = null
  }

  // The <ruter-map> this control belongs to
  get mapElement() {
    return this.#mapEl
  }

  // The maplibregl.Map, while the control is bound to one
  get map() {
    return this.#map
  }

  // Called by <ruter-map>
  bindMap(map, styleIsLoaded) {
    if (this.#map === map) return
    this.unbindMap()
    this.#map = map
    this.mapConnected?.(map)
    if (styleIsLoaded) this.notifyStyleLoaded()
    this.requestUpdate()
  }

  // Called by <ruter-map>
  unbindMap() {
    const map = this.#map
    if (!map) return
    for (const off of this.#off.splice(0)) off()
    this.mapDisconnected?.(map)
    this.#map = null
    this.styleIsLoaded = false
    this.requestUpdate()
  }

  // Called by <ruter-map> on every style.load
  notifyStyleLoaded() {
    this.styleIsLoaded = true
    this.styleLoaded?.(this.#map)
    this.requestUpdate()
  }

  // map.on(type, fn), taken off again when the control lets go of the map
  listen(type, fn) {
    const map = this.#map
    map.on(type, fn)
    this.#off.push(() => map.off(type, fn))
  }

  // The `label` attribute, or the default label in the control's language
  text(labels) {
    return this.label || t(labels, langFor(this))
  }

  // The button every control draws. pressed / expanded: true, false, or
  // undefined for no aria-pressed / aria-expanded. dataPressed: data-pressed on
  // the host, by default as aria-pressed. shape and size go on the
  // <ruter-button>; without size it takes the map's.
  renderButton({ icon, label, onClick, disabled = !this.#map, pressed, dataPressed = pressed === true, expanded, controls, iconStyle, shape, size }) {
    this.toggleAttribute("data-disabled", !!disabled)
    this.toggleAttribute("data-pressed", !!dataPressed)
    return html`<ruter-button variant="outline" square shape=${shape || nothing} size=${size || nothing}><button
      type="button"
      data-part="button"
      aria-label=${label}
      title=${label}
      aria-pressed=${pressed === undefined ? nothing : String(pressed)}
      aria-expanded=${expanded === undefined ? nothing : String(expanded)}
      aria-controls=${controls || nothing}
      ?disabled=${disabled}
      @click=${onClick}
    ><ruter-icon data-part="icon" name=${icon} style=${iconStyle || nothing}></ruter-icon></button></ruter-button>`
  }

  // data-state on the host, for styling
  setState(state) {
    if (this.dataset.state !== state) this.dataset.state = state
  }

  // Asks before a click or a method turns a toggle on or off: fires the
  // cancelable ruter:pressed-change { pressed, reason }, and returns false when
  // a listener called preventDefault(). reason: "trigger-press" (a click) or
  // "imperative-action" (a method call).
  requestPressed(pressed, reason) {
    return this.dispatchEvent(
      new CustomEvent("ruter:pressed-change", { bubbles: true, cancelable: true, detail: { pressed, reason } })
    )
  }
}
