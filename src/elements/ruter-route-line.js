import { RuterOverlay } from "./ruter-overlay.js"
import { readNumber, resolveColor } from "../theme.js"

const EMPTY = { type: "FeatureCollection", features: [] }

function eachCoordinate(geojson, fn) {
  const walk = (coords) => (typeof coords[0] === "number" ? fn(coords) : coords.forEach(walk))
  const visit = (g) => {
    if (!g) return
    if (g.type === "FeatureCollection") g.features.forEach((f) => visit(f.geometry))
    else if (g.type === "Feature") visit(g.geometry)
    else if (g.type === "GeometryCollection") g.geometries.forEach(visit)
    else if (g.coordinates) walk(g.coordinates)
  }
  visit(geojson)
}

/**
 * <ruter-route-line> — one or more routes drawn as casing + line, with a wide
 * invisible hit area so thin lines stay tappable.
 *
 * Attributes / properties
 *   src     URL of a GeoJSON document
 *   .data   GeoJSON object (instead of src). Every assignment redraws, even
 *           of the same object changed in place; null clears the line.
 *   fit     fit the map to the route each time it's loaded or set
 *   dashed  draw the line dashed
 *   .fitMap(options)  fit the map to the route now; options go to fitBounds
 *
 * A feature's own `color` property wins over the theme colour, so a route of
 * one LineString per edge, each with its own colour, draws as one line in
 * many colours (the casing is drawn under all of them).
 * Theme tokens: --ruter-route-color, --ruter-route-casing, --ruter-route-width, --ruter-route-casing-width
 * Events: ruter:feature-click { feature, properties, lngLat }
 */
export class RuterRouteLine extends RuterOverlay {
  static properties = {
    src: { type: String },
    // Always an update, so an app may hand back the same object it changed.
    data: { attribute: false, hasChanged: () => true },
    fit: { type: Boolean },
    dashed: { type: Boolean }
  }

  #loaded = null

  layerIds() {
    return ["casing", "line", "hit"].map((p) => `${this.uid}-${p}`)
  }

  clickLayerId() {
    return `${this.uid}-hit`
  }

  get geojson() {
    return this.data || this.#loaded || EMPTY
  }

  addLayers(map, beforeId) {
    const [casing, line, hit] = this.layerIds()
    map.addSource(this.sourceId, { type: "geojson", data: this.geojson })
    const round = { "line-cap": "round", "line-join": "round" }
    map.addLayer({ id: casing, type: "line", source: this.sourceId, layout: round, paint: {} }, beforeId)
    map.addLayer({ id: line, type: "line", source: this.sourceId, layout: round, paint: {} }, beforeId)
    map.addLayer(
      { id: hit, type: "line", source: this.sourceId, layout: round, paint: { "line-color": "#000", "line-opacity": 0, "line-width": 18 } },
      beforeId
    )
    this.applyTheme(map)
  }

  applyTheme(map) {
    const [casing, line] = this.layerIds()
    if (!map?.getLayer(line)) return
    const width = readNumber(this, "--ruter-route-width", 5)
    const casingWidth = readNumber(this, "--ruter-route-casing-width", 8)
    const scaled = (w) => ["interpolate", ["linear"], ["zoom"], 6, w * 0.4, 10, w, 14, w * 1.4]

    map.setPaintProperty(casing, "line-color", resolveColor(this, "--ruter-route-casing", "#faf7f1"))
    map.setPaintProperty(casing, "line-width", scaled(casingWidth))
    map.setPaintProperty(line, "line-color", ["coalesce", ["get", "color"], resolveColor(this, "--ruter-route-color", "#229966")])
    map.setPaintProperty(line, "line-width", scaled(width))
    map.setPaintProperty(line, "line-dasharray", this.dashed ? [1.5, 1.5] : undefined)
  }

  async updated(changed) {
    if (changed.has("src") && this.src) {
      const src = this.src
      const response = await fetch(src)
      if (src !== this.src) return
      this.#loaded = await response.json()
    }
    if (changed.has("src") || changed.has("data")) {
      await this.#push()
      if (this.fit) this.fitMap()
    }
    if (changed.has("dashed")) this.applyTheme(this.map)
  }

  async #push() {
    const mapEl = this.closest("ruter-map")
    if (!mapEl) return
    await mapEl.whenReady()
    mapEl.map.getSource(this.sourceId)?.setData(this.geojson)
  }

  fitMap(options = {}) {
    const map = this.map
    if (!map) return
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
    eachCoordinate(this.geojson, ([x, y]) => {
      minX = Math.min(minX, x); minY = Math.min(minY, y)
      maxX = Math.max(maxX, x); maxY = Math.max(maxY, y)
    })
    if (minX === Infinity) return
    map.fitBounds([[minX, minY], [maxX, maxY]], { padding: 48, duration: 0, ...options })
  }
}
