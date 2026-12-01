import { RuterMapControl } from "./ruter-map-control.js"

const LABEL = { da: "Globus", en: "Globe", de: "Globus" }

/**
 * <ruter-map-globe> — switches the map between the globe and the flat
 * (Mercator) projection. Needs MapLibre 5 or later; with an older MapLibre
 * it is disabled. The globe stays on across basemap changes.
 *
 * Attributes: label (default by lang: "Globus" / "Globe")
 * Parts: button (aria-pressed), icon (globe)
 * State: data-state="on|off|unavailable"
 */
export class RuterMapGlobe extends RuterMapControl {
  #on = false

  get available() {
    return typeof this.map?.setProjection === "function"
  }

  mapConnected(map) {
    if (typeof map.getProjection === "function") this.#on = map.getProjection()?.type === "globe"
  }

  // A new style brings its own projection; put the globe back
  styleLoaded(map) {
    if (this.#on && map.getProjection?.()?.type !== "globe") map.setProjection({ type: "globe" })
  }

  toggle() {
    if (!this.available || !this.styleIsLoaded) return
    this.#on = !this.#on
    this.map.setProjection({ type: this.#on ? "globe" : "mercator" })
    this.requestUpdate()
  }

  render() {
    const available = !this.map || this.available
    this.setState(!available ? "unavailable" : this.#on ? "on" : "off")
    return this.renderButton({
      icon: "globe",
      label: this.text(LABEL),
      pressed: this.#on,
      disabled: !this.map || !available || !this.styleIsLoaded,
      onClick: () => this.toggle()
    })
  }
}
