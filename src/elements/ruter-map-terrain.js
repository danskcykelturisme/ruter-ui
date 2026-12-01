import { RuterMapControl } from "./ruter-map-control.js"

const LABEL = { da: "Terræn", en: "Terrain", de: "Gelände" }
const SOURCE_ID = "ruter-terrain"

/**
 * <ruter-map-terrain> — turns 3D terrain on and off. It needs elevation
 * data: either `source`, the id of a raster-dem source the style already has,
 * or `src` / `tiles`, from which it adds one. Without any, it is disabled.
 * Terrain stays on across basemap changes.
 *
 * Attributes
 *   source        id of a raster-dem source in the style
 *   src           TileJSON URL of raster-dem tiles
 *   tiles         tile URL template of raster-dem tiles ({z}/{x}/{y})
 *   encoding      mapbox | terrarium                    default mapbox
 *   exaggeration  vertical exaggeration                 default 1
 *   label         overrides the label (default by lang: "Terræn" / "Terrain")
 *
 * Parts: button (aria-pressed), icon (mountain)
 * State: data-state="on|off|unavailable"
 */
export class RuterMapTerrain extends RuterMapControl {
  static properties = {
    source: { type: String },
    src: { type: String },
    tiles: { type: String },
    encoding: { type: String },
    exaggeration: { type: Number }
  }

  #on = false
  #styleChanging = false

  constructor() {
    super()
    this.exaggeration = 1
  }

  get available() {
    return !!(this.source || this.src || this.tiles)
  }

  // The raster-dem source this control's terrain uses
  get #sourceId() {
    return this.source || SOURCE_ID
  }

  mapConnected(map) {
    // A new style drops the terrain (and says so); that isn't the app turning it off
    this.listen("styledataloading", () => (this.#styleChanging = true))
    // The app may turn this terrain on or off itself (another source's terrain is off, for this control)
    this.listen("terrain", () => {
      if (this.#styleChanging) return
      const on = this.available && map.getTerrain()?.source === this.#sourceId
      if (on !== this.#on) {
        this.#on = on
        this.requestUpdate()
      }
    })
  }

  // A new style drops the terrain; put it back
  styleLoaded() {
    this.#styleChanging = false
    if (this.#on && !this.map.getTerrain()) this.#apply()
  }

  updated(changed) {
    if (this.#on && this.map && ["source", "src", "tiles", "encoding", "exaggeration"].some((k) => changed.has(k))) {
      this.#apply()
    }
  }

  toggle() {
    if (!this.map || !this.available) return
    this.#on = !this.#on
    if (this.#on) this.#apply()
    else this.map.setTerrain(null)
    this.requestUpdate()
  }

  render() {
    const available = this.available
    this.setState(!available ? "unavailable" : this.#on ? "on" : "off")
    return this.renderButton({
      icon: "mountain",
      label: this.text(LABEL),
      pressed: this.#on,
      disabled: !available || !this.map || !this.styleIsLoaded,
      onClick: () => this.toggle()
    })
  }

  #apply() {
    const map = this.map
    if (!map || !this.available) return
    const source = this.#sourceId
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
