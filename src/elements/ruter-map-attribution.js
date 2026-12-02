import { html } from "lit"
import { unsafeHTML } from "lit/directives/unsafe-html.js"
import { RuterMapControl } from "./ruter-map-control.js"

export const DEFAULT_ATTRIBUTION =
  '&copy; <a href="https://cykelturisme.dk" target="_blank" rel="noopener">Dansk Cykelturisme</a>'

const LABEL = { da: "Kortets kilder", en: "Map attribution", de: "Kartenquellen" }

let counter = 0

/**
 * <ruter-map-attribution> — the map's credits behind an info button. It
 * lists the attribution of every source in the basemap style (and of
 * sources the app adds), then the map's own `attribution`, which defaults
 * to Dansk Cykelturisme. It starts shut; the button opens and shuts it.
 *
 * <ruter-map> puts one in the bottom-right corner unless the app places its
 * own. The credits are HTML from the style and the app, as in MapLibre.
 *
 * Attributes: open (reflected), label (the button's; default by lang: "Kortets kilder" / "Map attribution")
 * Parts: button (aria-expanded), icon (info), text
 * State: data-open or data-closed (exactly one); data-state="open|closed" as before
 * Events: ruter:open-change { open, reason: "trigger-press" } before a click on
 *         the button opens or shuts it; cancelable: preventDefault() keeps it as
 *         it is. Setting `open` applies without it.
 *         ruter:open-change-complete { open } after every change, once any
 *         animation on the element has finished (the theme has none)
 */
export class RuterMapAttribution extends RuterMapControl {
  static properties = {
    open: { type: Boolean, reflect: true }
  }

  #id = `ruter-attribution-${++counter}`

  constructor() {
    super()
    this.open = false
  }

  mapConnected() {
    this.listen("sourcedata", (event) => {
      if (event.sourceDataType === "metadata") this.requestUpdate()
    })
    this.listen("styledata", () => this.requestUpdate())
  }

  // The credits, de-duplicated, in style order
  get credits() {
    const credits = []
    const map = this.map
    let ids = []
    try {
      ids = Object.keys(map?.getStyle()?.sources ?? {})
    } catch {
      // the style isn't there yet
    }
    for (const id of ids) {
      const credit = map.getSource(id)?.attribution
      if (credit) credits.push(credit)
    }
    credits.push(this.mapElement?.attribution || DEFAULT_ATTRIBUTION)
    return [...new Set(credits)]
  }

  updated(changed) {
    // The first render's `open` is the initial state, not a change
    if (changed.has("open") && changed.get("open") !== undefined) this.#complete(this.open)
  }

  render() {
    this.setState(this.open ? "open" : "closed")
    this.toggleAttribute("data-open", this.open)
    this.toggleAttribute("data-closed", !this.open)
    return html`${this.renderButton({
        icon: "info",
        label: this.text(LABEL),
        expanded: this.open,
        controls: this.#id,
        disabled: false,
        shape: "pill",
        size: "sm",
        onClick: () => this.#toggle("trigger-press")
      })}<div data-part="text" id=${this.#id} ?hidden=${!this.open}>${unsafeHTML(this.credits.join(" · "))}</div>`
  }

  #toggle(reason) {
    const open = !this.open
    const event = new CustomEvent("ruter:open-change", { bubbles: true, cancelable: true, detail: { open, reason } })
    if (this.dispatchEvent(event)) this.open = open
  }

  // ruter:open-change-complete once the animations the change started have run
  #complete(open) {
    requestAnimationFrame(() => {
      const running = this.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => {}))
      Promise.all(running).then(() => {
        if (this.open !== open) return // changed again meanwhile; that change completes instead
        this.dispatchEvent(new CustomEvent("ruter:open-change-complete", { bubbles: true, detail: { open } }))
      })
    })
  }
}
