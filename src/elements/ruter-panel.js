import { RuterPopup } from "./ruter-popup.js"

const NO_PADDING = { top: 0, right: 0, bottom: 0, left: 0 }

/**
 * <ruter-panel> — a panel over a <ruter-map>: the details of a clicked route,
 * road segment or POI, a form, a route planner. A card at one side of the
 * map on wider screens, a bottom sheet on phones. Server-rendered markup; the
 * `open` attribute shows it, so a panel rendered open needs no JavaScript.
 *
 *   <ruter-map …>
 *     …
 *     <ruter-panel open>
 *       <div data-part="header">
 *         <h2 data-part="title">Vestkystruten</h2>
 *         <button type="button" data-part="close"><ruter-icon name="x"></ruter-icon></button>
 *       </div>
 *       <div data-part="content">…</div>
 *       <div data-part="footer">…</div>
 *     </ruter-panel>
 *   </ruter-map>
 *
 * Place it inside <ruter-map> (a wrapper such as a <turbo-frame> in between is
 * fine). Every part is optional; header, content and footer are its children.
 *
 * Attributes
 *   open        shown (reflects .open)
 *   side        start | end   the side it sits on, on wider screens (default start)
 *   lang        (inherited) language of the close button's default label
 *
 * Custom properties
 *   --ruter-panel-width   width beside the map (default 22rem); set it on a panel
 *                         to give that panel its own: a length, or a % of the map
 *   --ruter-panel-height  most of the map a bottom sheet covers (default 60%)
 *
 * Behaviour
 *   Open and close, Escape, focus and labelling as RuterPopup (ruter-popup.js).
 *   While open, the map's padding covers the panel, so fitting a route (e.g.
 *   <ruter-route-line fit>), flyTo and easeTo centre in the part of the map that
 *   shows. Setting the padding doesn't move the map. Open panels own the map's
 *   padding: an app that sets its own padding should set it on the call instead.
 *
 * Methods: show(), hide(), toggle()
 * Events:  ruter:panel-toggle { open }
 */
export class RuterPanel extends RuterPopup {
  static toggleEvent = "ruter:panel-toggle"

  #mapEl = null
  #resizes = new ResizeObserver(() => this.#pad())
  #pendingPad = false

  connectedCallback() {
    this.#mapEl = this.closest("ruter-map")
    if (!this.#mapEl) console.warn("<ruter-panel> must be placed inside <ruter-map>")
    super.connectedCallback()
    if (!this.#mapEl) return
    this.#resizes.observe(this)
    this.#resizes.observe(this.#mapEl)
    customElements
      .whenDefined("ruter-map")
      .then(() => this.#mapEl?.whenReady())
      .then(() => this.#pad())
  }

  disconnectedCallback() {
    super.disconnectedCallback()
    this.#resizes.disconnect()
    const mapEl = this.#mapEl
    this.#mapEl = null
    this.#padMap(mapEl)
  }

  toggled(open, { initial }) {
    if (!initial) this.#pad()
  }

  #pad() {
    this.#padMap(this.#mapEl)
  }

  // Pads the map clear of every open panel in it. Changes only the padding:
  // the point at the centre of the visible area stays where it is on screen.
  #padMap(mapEl) {
    const map = mapEl?.map
    if (!map) return
    // A jump would stop a flight under way (an app's fitBounds right after
    // show(), say), so wait for it to end.
    if (map.isMoving()) {
      if (!this.#pendingPad) {
        this.#pendingPad = true
        map.once("moveend", () => {
          this.#pendingPad = false
          this.#padMap(mapEl)
        })
      }
      return
    }

    const padding = panelPadding(mapEl)
    const current = map.getPadding()
    if (Object.keys(padding).every((edge) => Math.round(current[edge] ?? 0) === padding[edge])) return

    const width = mapEl.clientWidth
    const height = mapEl.clientHeight
    const center = map.unproject([
      padding.left + (width - padding.left - padding.right) / 2,
      padding.top + (height - padding.top - padding.bottom) / 2
    ])
    map.jumpTo({ center, padding })
  }
}

// The map edges covered by its open panels. offset* leave out the slide-in
// translate, so this is where a panel ends up, not where it is mid-slide.
function panelPadding(mapEl) {
  const padding = { ...NO_PADDING }
  const width = mapEl.clientWidth
  const height = mapEl.clientHeight
  for (const panel of mapEl.querySelectorAll("ruter-panel[open]")) {
    if (panel.closest("ruter-map") !== mapEl || panel.offsetParent !== mapEl) continue
    const { offsetLeft: x, offsetTop: y, offsetWidth: w } = panel
    if (w >= width - 1) padding.bottom = Math.max(padding.bottom, height - y) // a bottom sheet
    else if (x + w / 2 < width / 2) padding.left = Math.max(padding.left, x + w)
    else padding.right = Math.max(padding.right, width - x)
  }
  for (const edge in padding) padding[edge] = Math.max(0, Math.round(padding[edge]))
  return padding
}
