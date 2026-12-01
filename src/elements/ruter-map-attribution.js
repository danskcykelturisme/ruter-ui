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
 * State: data-state="open|closed"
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

  render() {
    this.setState(this.open ? "open" : "closed")
    return html`${this.renderButton({
        icon: "info",
        label: this.text(LABEL),
        expanded: this.open,
        controls: this.#id,
        disabled: false,
        shape: "pill",
        size: "sm",
        onClick: () => (this.open = !this.open)
      })}<div data-part="text" id=${this.#id} ?hidden=${!this.open}>${unsafeHTML(this.credits.join(" · "))}</div>`
  }
}
