import { RuterPopup } from "./ruter-popup.js"

const NO_PADDING = { top: 0, right: 0, bottom: 0, left: 0 }

// Swipe to close: let go past this much of the sheet's height, or moving down
// faster than this (px/ms, over the last 100ms), and it closes.
const SWIPE_CLOSE_FRACTION = 0.3
const SWIPE_FLICK_SPEED = 0.5
const SWIPE_FLICK_WINDOW = 100
// A drag that starts on one of these in the header is theirs, not a swipe.
const INTERACTIVE = "a[href], button, input, select, textarea, label, [contenteditable]:not([contenteditable=false]), [tabindex]"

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
 * A [data-part="description"] anywhere in it describes the dialog.
 *
 * Attributes
 *   open        shown (reflects .open)
 *   side        start | end   the side it sits on, on wider screens (default start)
 *   lang        (inherited) language of the close button's default label
 *
 * State attributes (set by the element)
 *   data-open / data-closed, data-starting-style, data-ending-style  as RuterPopup
 *   data-swiping   while the bottom sheet is dragged down by its header
 *
 * Custom properties
 *   --ruter-panel-width   width beside the map (default 22rem); set it on a panel
 *                         to give that panel its own: a length, or a % of the map
 *   --ruter-panel-height  most of the map a bottom sheet covers (default 60%)
 *   --ruter-panel-swipe-y how far the sheet is dragged down (set by the element,
 *                         while data-swiping)
 *
 * Behaviour
 *   Open and close, Escape, focus, labelling and animation as RuterPopup
 *   (ruter-popup.js). While open, the map's padding covers the panel, so fitting
 *   a route (e.g. <ruter-route-line fit>), flyTo and easeTo centre in the part of
 *   the map that shows. Setting the padding doesn't move the map. Open panels
 *   own the map's padding: an app that sets its own padding should set it on the
 *   call instead.
 *   As a bottom sheet (full width, as on phones) it follows a drag down that
 *   starts on its header (not on a button or link there). Let go past 30% of
 *   its height, or flicked, it closes (reason "swipe"); otherwise it springs back.
 *
 * Methods: show(), hide(), toggle()
 * Events:  ruter:open-change { open, reason } (cancelable; reason also "swipe"),
 *          ruter:open-change-complete { open }, ruter:panel-toggle { open }
 */
export class RuterPanel extends RuterPopup {
  static toggleEvent = "ruter:panel-toggle"

  #mapEl = null
  #resizes = new ResizeObserver(() => this.#pad())
  #pendingPad = false
  #swipe = null

  connectedCallback() {
    this.#mapEl = this.closest("ruter-map")
    if (!this.#mapEl) console.warn("<ruter-panel> must be placed inside <ruter-map>")
    super.connectedCallback()
    this.addEventListener("pointerdown", this.#onPointerDown)
    if (!this.#mapEl) return
    this.#resizes.observe(this)
    this.#resizes.observe(this.#mapEl)
    customElements
      .whenDefined("ruter-map")
      .then(() => this.#mapEl?.whenReady())
      .then(() => this.#pad())
  }

  disconnectedCallback() {
    this.removeEventListener("pointerdown", this.#onPointerDown)
    this.#endSwipe(false)
    super.disconnectedCallback()
    this.#resizes.disconnect()
    const mapEl = this.#mapEl
    this.#mapEl = null
    this.#padMap(mapEl)
  }

  toggled(open, { initial }) {
    if (!open) this.#endSwipe(false)
    if (!initial) this.#pad()
  }

  // Swipe to close: a bottom sheet follows a drag down from its header.
  #onPointerDown = (event) => {
    if (this.#swipe || !this.open || !event.isPrimary || event.button !== 0) return
    const header = event.target.closest?.('[data-part="header"]')
    if (!header || !this.parts("header").includes(header) || !isSheet(this)) return
    const control = event.target.closest(INTERACTIVE)
    if (control && header.contains(control)) return
    const sample = { y: event.clientY, t: event.timeStamp }
    this.#swipe = { id: event.pointerId, y: event.clientY, dy: 0, height: this.offsetHeight, samples: [sample] }
    try {
      this.setPointerCapture(event.pointerId)
    } catch {
      // Not an active pointer (a synthetic event): follow it without capture.
    }
    this.addEventListener("pointermove", this.#onPointerMove)
    this.addEventListener("pointerup", this.#onPointerUp)
    this.addEventListener("pointercancel", this.#onPointerCancel)
  }

  #onPointerMove = (event) => {
    const swipe = this.#swipe
    if (event.pointerId !== swipe?.id) return
    swipe.samples.push({ y: event.clientY, t: event.timeStamp })
    swipe.samples = swipe.samples.filter((s) => event.timeStamp - s.t <= SWIPE_FLICK_WINDOW)
    swipe.dy = Math.max(0, event.clientY - swipe.y)
    if (swipe.dy > 0) this.setAttribute("data-swiping", "")
    this.style.setProperty("--ruter-panel-swipe-y", `${swipe.dy}px`)
  }

  #onPointerUp = (event) => {
    if (event.pointerId !== this.#swipe?.id) return
    const { dy, height, samples } = this.#swipe
    // A flick: moving down fast over the moment before it's let go
    const first = samples.find((s) => event.timeStamp - s.t <= SWIPE_FLICK_WINDOW)
    const dt = first ? event.timeStamp - first.t : 0
    const flick = dt > 0 && (event.clientY - first.y) / dt > SWIPE_FLICK_SPEED && dy > 16
    this.#endSwipe(dy > height * SWIPE_CLOSE_FRACTION || flick)
  }

  #onPointerCancel = (event) => {
    if (event.pointerId === this.#swipe?.id) this.#endSwipe(false)
  }

  // Closes (unless an open-change listener cancels it), or springs back from
  // where the drag left it: the theme's transition runs from there either way.
  #endSwipe(close) {
    const swipe = this.#swipe
    if (!swipe) return
    this.#swipe = null
    this.removeEventListener("pointermove", this.#onPointerMove)
    this.removeEventListener("pointerup", this.#onPointerUp)
    this.removeEventListener("pointercancel", this.#onPointerCancel)
    if (this.hasPointerCapture?.(swipe.id)) this.releasePointerCapture(swipe.id)
    this.removeAttribute("data-swiping")
    if (close) this.requestOpen(false, "swipe")
    this.style.removeProperty("--ruter-panel-swipe-y")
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

// A bottom sheet: as wide as what it's placed in.
function isSheet(panel) {
  const parent = panel.offsetParent
  return !!parent && panel.offsetWidth >= parent.clientWidth - 1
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
