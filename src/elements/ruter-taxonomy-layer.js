import { RuterOverlay } from "./ruter-overlay.js"
import {
  modeProperty,
  suitabilityColorExpression,
  suitabilityKeyExpression,
  trafficWidthExpression
} from "../taxonomy.js"
import { scaleColors } from "../theme.js"

/**
 * <ruter-taxonomy-layer> — the road taxonomy (vejtaxonomi) vector tiles,
 * coloured by cycling or hiking suitability.
 *
 * Attributes
 *   tiles         tile URL template, e.g. https://…/public.roadtaxonomy_tiles/{z}/{x}/{y}.pbf
 *   source-layer  MVT layer name               default "public.roadtaxonomy_tiles"
 *   mode          cycling | hiking              default "cycling"
 *   property      raw property name, overrides mode
 *   hide          space-separated suitability keys to hide, e.g. "illegal unsafe"
 *   width-by      traffic | none                default "traffic"
 *   min-zoom      number                        default 6
 *
 * Theme tokens: --ruter-suitability-<key> (defaults from taxonomy.json)
 * Events: ruter:feature-click { feature, properties, lngLat }
 */
export class RuterTaxonomyLayer extends RuterOverlay {
  static properties = {
    tiles: { type: String },
    sourceLayer: { type: String, attribute: "source-layer" },
    mode: { type: String },
    property: { type: String },
    hide: { type: String },
    widthBy: { type: String, attribute: "width-by" },
    minZoom: { type: Number, attribute: "min-zoom" }
  }

  constructor() {
    super()
    this.sourceLayer = "public.roadtaxonomy_tiles"
    this.mode = "cycling"
    this.widthBy = "traffic"
    this.minZoom = 6
  }

  get lineId() {
    return `${this.uid}-line`
  }

  layerIds() {
    return [this.lineId]
  }

  clickLayerId() {
    return this.lineId
  }

  get valueProperty() {
    return this.property || modeProperty(this.mode)
  }

  addLayers(map, beforeId) {
    if (!this.tiles) return
    map.addSource(this.sourceId, { type: "vector", tiles: [this.tiles], minzoom: 0, maxzoom: 22 })
    map.addLayer(
      {
        id: this.lineId,
        type: "line",
        source: this.sourceId,
        "source-layer": this.sourceLayer,
        minzoom: this.minZoom,
        layout: { "line-cap": "round", "line-join": "round" },
        paint: this.#paint(),
        ...(this.#filter() ? { filter: this.#filter() } : {})
      },
      beforeId
    )
  }

  applyTheme(map) {
    if (map?.getLayer(this.lineId)) map.setPaintProperty(this.lineId, "line-color", this.#colorExpression())
  }

  updated(changed) {
    const map = this.map
    if (!map) return
    if (changed.has("tiles") || changed.has("sourceLayer") || changed.has("minZoom")) {
      this.reattach()
      return
    }
    if (!map.getLayer(this.lineId)) return
    if (changed.has("mode") || changed.has("property") || changed.has("widthBy")) {
      for (const [key, value] of Object.entries(this.#paint())) map.setPaintProperty(this.lineId, key, value)
    }
    if (changed.has("mode") || changed.has("property") || changed.has("hide")) {
      map.setFilter(this.lineId, this.#filter())
    }
  }

  #colorExpression() {
    return suitabilityColorExpression(this.valueProperty, scaleColors(this, "suitability"))
  }

  #filter() {
    const hidden = (this.hide || "").split(/\s+/).filter(Boolean)
    if (!hidden.length) return null
    return ["match", suitabilityKeyExpression(this.valueProperty), hidden, false, true]
  }

  // Thin and faint when zoomed out; traffic-weighted from z13 (from lab.ruter.dk).
  #paint() {
    const base = this.widthBy === "traffic" ? trafficWidthExpression() : 2.5
    return {
      "line-color": this.#colorExpression(),
      "line-width": [
        "interpolate", ["exponential", 1.5], ["zoom"],
        6, 0.3,
        7, 0.5,
        10, 1.5,
        13, ["*", 0.8, base],
        16, ["*", 1.2, base],
        18, ["*", 1.5, base]
      ],
      "line-opacity": ["interpolate", ["linear"], ["zoom"], 6, 0.5, 7, 0.6, 10, 0.75, 13, 0.85]
    }
  }
}
