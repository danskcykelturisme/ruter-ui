import { RuterMapControl } from "./ruter-map-control.js"

const LABEL = { da: "Terræn", en: "Terrain", de: "Gelände" }
const SOURCE_ID = "ruter-terrain"

/**
 * <ruter-map-terrain> — turns 3D terrain on and off. It needs elevation
 * data: either `source`, the id of a raster-dem source the style already has,
 * or `src` / `tiles`, from which it adds one. Without any, it is disabled.
 * Terrain stays on across basemap changes.
 *
 * A toggle, as Base UI's: `pressed` is the state. Written in the markup
 * (<ruter-map-terrain pressed …>) the terrain is on once the style has
 * loaded; set by the app it applies without an event; it follows the
 * control's own changes, and the app's own map.setTerrain() for its source.
 *
 * Attributes
 *   pressed       (reflected) on: the terrain is shown
 *   source        id of a raster-dem source in the style
 *   src           TileJSON URL of raster-dem tiles
 *   tiles         tile URL template of raster-dem tiles ({z}/{x}/{y})
 *   encoding      mapbox | terrarium                    default mapbox
 *   exaggeration  vertical exaggeration                 default 1
 *   label         overrides the label (default by lang: "Terræn" / "Terrain")
 *
 * Parts: button (aria-pressed), icon (mountain)
 * State: data-state="on|off|unavailable"; data-pressed while on, data-disabled
 * Events: ruter:pressed-change { pressed, reason } before a click
 *         ("trigger-press") or .toggle() ("imperative-action") changes it;
 *         cancelable: preventDefault() keeps the terrain as it is
 * Methods: .toggle()
 */
export class RuterMapTerrain extends RuterMapControl {
  static properties = {
    pressed: { type: Boolean, reflect: true },
    source: { type: String },
    src: { type: String },
    tiles: { type: String },
    encoding: { type: String },
    exaggeration: { type: Number }
  }

  #styleChanging = false
  #applying = false

  constructor() {
    super()
    this.pressed = false
    this.exaggeration = 1
  }

  get available() {
    return !!(this.source || this.src || this.tiles)
  }

  // The raster-dem source this control's terrain uses
  get #sourceId() {
    return this.source || SOURCE_ID
  }

  // Whether the map shows this control's terrain
  get #shown() {
    return this.available && this.map?.getTerrain()?.source === this.#sourceId
  }

  // A style the terrain can be set on
  get #ready() {
    return !!this.map && this.available && this.styleIsLoaded && !this.#styleChanging
  }

  mapConnected() {
    // Loading until styleLoaded() says otherwise: a new map loads its first
    // style before the control can listen for styledataloading
    this.#styleChanging = true
    // A new style drops the terrain (and says so); that isn't the app turning it off
    this.listen("styledataloading", () => (this.#styleChanging = true))
    // The app may turn this terrain on or off itself (another source's terrain is off, for this control)
    this.listen("terrain", () => {
      if (this.#styleChanging || this.#applying) return
      const shown = this.#shown
      if (shown !== this.pressed) this.pressed = shown
    })
  }

  // A new style drops the terrain; put it back
  styleLoaded() {
    this.#styleChanging = false
    this.#sync()
  }

  updated(changed) {
    if (this.pressed && ["source", "src", "tiles", "encoding", "exaggeration"].some((k) => changed.has(k))) {
      if (this.#ready) this.#apply()
    } else if (changed.has("pressed")) this.#sync()
  }

  toggle() {
    this.#toggle("imperative-action")
  }

  render() {
    const available = this.available
    this.setState(!available ? "unavailable" : this.pressed ? "on" : "off")
    return this.renderButton({
      icon: "mountain",
      label: this.text(LABEL),
      pressed: available && this.pressed,
      disabled: !available || !this.map || !this.styleIsLoaded,
      onClick: () => this.#toggle("trigger-press")
    })
  }

  #toggle(reason) {
    if (!this.#ready) return
    const pressed = !this.pressed
    if (!this.requestPressed(pressed, reason)) return
    this.pressed = pressed
    this.#sync()
  }

  // The map's terrain follows `pressed`
  #sync() {
    if (!this.#ready) return
    const shown = this.#shown
    if (this.pressed && !shown) this.#apply()
    else if (!this.pressed && shown) this.map.setTerrain(null)
  }

  #apply() {
    const map = this.map
    if (!map || !this.available) return
    const source = this.#sourceId
    this.#applying = true
    try {
      this.#setTerrain(map, source)
    } finally {
      this.#applying = false
    }
  }

  #setTerrain(map, source) {
    if (!this.source) {
      if (map.getSource(source)) {
        map.setTerrain(null)
        map.removeSource(source)
      }
      map.addSource(source, {
        type: "raster-dem",
        ...(this.src ? { url: this.src } : { tiles: [this.tiles] }),
        tileSize: 256,
        encoding: this.encoding || "mapbox"
      })
    }
    map.setTerrain({ source, exaggeration: this.exaggeration })
  }
}
