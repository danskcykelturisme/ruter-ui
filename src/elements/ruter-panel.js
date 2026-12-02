import { RuterPopup, reducedMotion } from "./ruter-popup.js"

const NO_PADDING = { top: 0, right: 0, bottom: 0, left: 0 }

// Swipe to close. Let go, and the sheet carries on at the finger's speed
// (measured over the last VELOCITY_WINDOW ms) on a spring, to wherever the
// throw would come to rest: closed if that's past half its height, else open.
// The spring is Apple's sheet response, critically damped: an overshoot
// would lift the sheet off the map's bottom edge.
const VELOCITY_WINDOW = 100
const SPRING_RESPONSE = 0.3
const DECELERATION = 0.998 // UIScrollView's normal rate, for projecting a throw
const FRAME = 1 / 60
// Pulled up, the sheet resists, lifting at most this far (px). The theme's
// skirt under a [data-swiping] sheet covers the gap, so keep it below that.
const PULL_LIMIT = 40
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
 *   data-swiping   while the bottom sheet is dragged by its header, and while
 *                  it springs open or closed from the drag
 *
 * Custom properties
 *   --ruter-panel-width   width beside the map (default 22rem); set it on a panel
 *                         to give that panel its own: a length, or a % of the map
 *   --ruter-panel-height  most of the map a bottom sheet covers (default 60%)
 *   --ruter-panel-swipe-y how far below its resting place the sheet is held (set
 *                         by the element, while data-swiping)
 *
 * Behaviour
 *   Open and close, Escape, focus, labelling and animation as RuterPopup
 *   (ruter-popup.js). While open, the map's padding covers the panel, so fitting
 *   a route (e.g. <ruter-route-line fit>), flyTo and easeTo centre in the part of
 *   the map that shows. Setting the padding doesn't move the map. Open panels
 *   own the map's padding: an app that sets its own padding should set it on the
 *   call instead.
 *   As a bottom sheet (full width, as on phones) it follows a drag that starts
 *   on its header (not on a button or link there), resisting being pulled up.
 *   Let go, it carries on at the finger's speed on a spring, to wherever the
 *   throw would come to rest: past half its height it closes (reason "swipe"),
 *   otherwise it springs back open. Caught while it moves, it stops under the
 *   finger; caught on its way out, it opens again (reason "swipe").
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
  // The drag under way: { id, startY, from, y, samples }
  #drag = null
  // The spring under way: { animation, at }
  #spring = null
  // Re-opening a sheet caught on its way out
  #catching = false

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
    this.#stopTracking()
    this.#rest()
    super.disconnectedCallback()
    this.#resizes.disconnect()
    const mapEl = this.#mapEl
    this.#mapEl = null
    this.#padMap(mapEl)
  }

  toggled(open, { initial }) {
    if (!initial) this.#pad()
    // Opened or closed while in hand or on a spring (by a close button,
    // Escape, the app): it heads there from where it is, at the speed it's going.
    if (initial || this.#catching || !(this.#drag || this.#spring)) return
    const { y, v } = this.#drag ? { y: this.#drag.y, v: velocity(this.#drag.samples) } : this.#offset()
    this.#stopTracking()
    this.#springTo(open ? 0 : this.offsetHeight, y, v)
  }

  // Swipe to close: a bottom sheet follows a drag on its header, 1:1. Caught
  // mid-flight (opening, closing, springing back), it stops under the finger;
  // caught on its way out, it opens again.
  #onPointerDown = (event) => {
    if (this.#drag || !event.isPrimary || event.button !== 0) return
    if (!this.open && !this.hasAttribute("data-ending-style")) return
    const header = event.target.closest?.('[data-part="header"]')
    if (!header || !this.parts("header").includes(header) || !isSheet(this)) return
    const control = event.target.closest(INTERACTIVE)
    if (control && header.contains(control)) return

    const moving = !!this.#spring || this.getAnimations().length > 0
    const { y: from, v } = moving ? this.#offset() : { y: 0, v: 0 }
    if (moving) this.#hold(from)
    if (!this.open) {
      this.#catching = true
      const reopened = this.requestOpen(true, "swipe")
      this.#catching = false
      if (!reopened) return this.#springTo(this.offsetHeight, from, v)
    }

    this.#drag = { id: event.pointerId, startY: event.clientY, from, y: from, samples: [] }
    this.#track(event)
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
    const drag = this.#drag
    if (event.pointerId !== drag?.id) return
    this.#track(event)
    const y = drag.from + event.clientY - drag.startY
    drag.y = y < 0 ? -rubberband(-y, PULL_LIMIT) : y
    this.#hold(drag.y)
  }

  // Let go, it springs to where the throw would come to rest: closed (unless
  // an open-change listener cancels it) or back open.
  #onPointerUp = (event) => {
    const drag = this.#drag
    if (event.pointerId !== drag?.id) return
    this.#track(event)
    // Pressed and let go without moving it (a tap): nothing to do
    if (!this.hasAttribute("data-swiping")) return this.#stopTracking()
    const v = velocity(drag.samples)
    // Closing hands the drag to toggled(), which springs it out from here
    if (drag.y + project(v) > this.offsetHeight / 2 && this.requestOpen(false, "swipe")) return
    this.#stopTracking()
    this.#springTo(0, drag.y, v)
  }

  #onPointerCancel = (event) => {
    const drag = this.#drag
    if (event.pointerId !== drag?.id) return
    this.#stopTracking()
    if (this.hasAttribute("data-swiping")) this.#springTo(0, drag.y, 0)
  }

  // Keeps the recent pointer positions, for the speed it's let go at.
  #track(event) {
    const samples = this.#drag.samples.filter((s) => event.timeStamp - s.t <= VELOCITY_WINDOW)
    samples.push({ y: event.clientY, t: event.timeStamp })
    this.#drag.samples = samples
  }

  #stopTracking() {
    const drag = this.#drag
    if (!drag) return
    this.#drag = null
    this.removeEventListener("pointermove", this.#onPointerMove)
    this.removeEventListener("pointerup", this.#onPointerUp)
    this.removeEventListener("pointercancel", this.#onPointerCancel)
    if (this.hasPointerCapture?.(drag.id)) this.releasePointerCapture(drag.id)
  }

  // Where the sheet is now, in px below its resting place, and how fast it's
  // going: on a spring, or mid-way through the theme's transition.
  #offset() {
    if (this.#spring) {
      const { animation, at } = this.#spring
      return at((animation.currentTime ?? 0) / 1000)
    }
    const parent = this.offsetParent
    if (!parent) return { y: 0, v: 0 }
    const rest = parent.getBoundingClientRect().top + parent.clientTop + this.offsetTop
    return { y: this.getBoundingClientRect().top - rest, v: 0 }
  }

  // Holds the sheet y px below its resting place, out of the theme's
  // transitions (data-swiping), stopping any spring.
  #hold(y) {
    this.#spring?.animation.cancel()
    this.#spring = null
    this.style.setProperty("--ruter-panel-swipe-y", `${y}px`)
    this.setAttribute("data-swiping", "")
  }

  // Springs from `from` to `to` (px below the resting place), setting off at
  // `velocity` px/s. A Web Animation, so RuterPopup waits for it to close.
  #springTo(to, from, velocity) {
    this.#hold(to) // where it ends up, under the animation
    if (reducedMotion()) return this.#rest()
    const at = spring(from, to, velocity)
    const frames = []
    for (let t = 0; t < 2; t += FRAME) {
      const { y, v } = at(t)
      if (Math.abs(y - to) < 0.5 && Math.abs(v) < 10) break
      frames.push({ translate: `0 ${y}px` })
    }
    if (!frames.length) return this.#rest()
    frames.push({ translate: `0 ${to}px` })
    const animation = this.animate(frames, { duration: (frames.length - 1) * FRAME * 1000, easing: "linear" })
    this.#spring = { animation, at }
    animation.finished.then(
      () => this.#spring?.animation === animation && this.#rest(),
      () => {}
    )
  }

  // Hands the sheet back to the theme where it is (open or closed), with no
  // transition from the held position to the theme's.
  #rest() {
    this.#spring?.animation.cancel()
    this.#spring = null
    if (!this.hasAttribute("data-swiping")) return
    const transition = this.style.transition
    this.style.transition = "none"
    this.removeAttribute("data-swiping")
    this.style.removeProperty("--ruter-panel-swipe-y")
    getComputedStyle(this).translate // apply it now, untransitioned
    this.style.transition = transition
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

// A critically damped spring from `from` to `to`, setting off at `velocity`
// (px/s): where it is, and how fast it's going, t seconds in.
function spring(from, to, velocity) {
  const w = (2 * Math.PI) / SPRING_RESPONSE
  const x0 = from - to
  const b = velocity + w * x0
  return (t) => {
    const e = Math.exp(-w * t)
    const x = x0 + b * t
    return { y: to + e * x, v: e * (b - w * x) }
  }
}

// How far a throw at `velocity` (px/s) would carry on, decelerating like a scroll view.
function project(velocity) {
  return ((velocity / 1000) * DECELERATION) / (1 - DECELERATION)
}

// The finger's speed (px/s) over the samples kept.
function velocity(samples) {
  const first = samples[0]
  const last = samples.at(-1)
  return last && last.t > first.t ? ((last.y - first.y) / (last.t - first.t)) * 1000 : 0
}

// Pulled `distance` px past its resting place, it moves less and less: never more than `limit`.
function rubberband(distance, limit) {
  const c = 0.55
  return (distance * limit * c) / (limit + c * distance)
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
