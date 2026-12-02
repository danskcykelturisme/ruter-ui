import { RuterMapControl } from "./ruter-map-control.js"

const LABEL = { da: "Globus", en: "Globe", de: "Globus" }

/**
 * <ruter-map-globe> — switches the map between the globe and the flat
 * (Mercator) projection. Needs MapLibre 5 or later; with an older MapLibre
 * it is disabled. The globe stays on across basemap changes.
 *
 * A toggle, as Base UI's: `pressed` is the state. Written in the markup
 * (<ruter-map-globe pressed>) the map starts as a globe once its style has
 * loaded; set by the app it applies without an event; it follows the
 * control's own changes.
 *
 * Attributes
 *   pressed  (reflected) on: the globe projection
 *   label    overrides the label (default by lang: "Globus" / "Globe")
 *
 * Parts: button (aria-pressed), icon (globe)
 * State: data-state="on|off|unavailable"; data-pressed while on, data-disabled
 * Events: ruter:pressed-change { pressed, reason } before a click
 *         ("trigger-press") or .toggle() ("imperative-action") changes it;
 *         cancelable: preventDefault() keeps the projection as it is
 * Methods: .toggle()
 */
export class RuterMapGlobe extends RuterMapControl {
  static properties = {
    pressed: { type: Boolean, reflect: true }
  }

  constructor() {
    super()
    this.pressed = false
  }

  get available() {
    return typeof this.map?.setProjection === "function"
  }

  // A map that is already a globe turns the control on
  mapConnected(map) {
    if (isGlobe(map)) this.pressed = true
  }

  // A new style brings its own projection: put the globe back, or follow a
  // style that is a globe itself
  styleLoaded(map) {
    if (this.pressed) this.#sync()
    else if (isGlobe(map)) this.pressed = true
  }

  updated(changed) {
    if (changed.has("pressed")) this.#sync()
  }

  toggle() {
    this.#toggle("imperative-action")
  }

  render() {
    const available = !this.map || this.available
    this.setState(!available ? "unavailable" : this.pressed ? "on" : "off")
    return this.renderButton({
      icon: "globe",
      label: this.text(LABEL),
      pressed: available && this.pressed,
      disabled: !this.map || !available || !this.styleIsLoaded,
      onClick: () => this.#toggle("trigger-press")
    })
  }

  #toggle(reason) {
    if (!this.available || !this.styleIsLoaded) return
    const pressed = !this.pressed
    if (!this.requestPressed(pressed, reason)) return
    this.pressed = pressed
    this.#sync()
  }

  // The map's projection follows `pressed`, once the style is there
  #sync() {
    const map = this.map
    if (!this.available || !this.styleIsLoaded) return
    const globe = isGlobe(map)
    if (this.pressed && !globe) map.setProjection({ type: "globe" })
    else if (!this.pressed && globe) map.setProjection({ type: "mercator" })
  }
}

function isGlobe(map) {
  return map.getProjection?.()?.type === "globe"
}
