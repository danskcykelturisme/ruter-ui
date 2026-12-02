import { RuterOverlay } from "./ruter-overlay.js"
import {
  modeProperty,
  suitabilityColorExpression,
  suitabilityKeyExpression,
  trafficWidthExpression
} from "../taxonomy.js"
import { readNumber, resolveColor, scaleColors } from "../theme.js"

// A road's id: MapLibre's, else the raw MVT id (when promoteId finds no
// property), else an `id` property.
function featureId(feature) {
  return feature?.id ?? feature?._vectorTileFeature?.id ?? feature?.properties?.id ?? null
}

// selected="123" is the number 123, as MVT ids are; other text stays text.
const idConverter = {
  fromAttribute: (value) => (value == null || value === "" ? null : /^-?\d+$/.test(value) ? Number(value) : value),
  toAttribute: (value) => (value == null ? null : String(value))
}

const ACTIVE = [
  "any",
  ["boolean", ["feature-state", "hover"], false],
  ["boolean", ["feature-state", "selected"], false]
]

const HIT_WIDTH = 16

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
 *   interactive   hovering a road highlights it, clicking selects it, with a
 *                 pointer cursor; only from interactive-min-zoom
 *   interactive-min-zoom  number                default 10
 *   selected      the selected road's feature id (reflects; also set by a
 *                 click with `interactive`). Highlighted with or without
 *                 `interactive`, e.g. for a deep link.
 *   inert         (global attribute) no pointer input at all: no cursor,
 *                 hover, selection by click or ruter:feature-click
 *
 * Properties / methods
 *   .filter            a MapLibre filter expression ANDed with `hide`, e.g.
 *                      ["in", ["get", "infrastruktur"], ["literal", [1, 2]]].
 *                      Expression syntax only. Kept across style reloads and
 *                      applied to the hit area and highlight too. null clears it.
 *   .selected          as the attribute
 *   .select(id)        select a road by feature id (highlight only; no camera move)
 *   .clearSelection()  select none
 *
 * Every road has a wide invisible hit area, so ruter:feature-click is easy to
 * hit. Hover and selection are MapLibre feature-state (`hover`, `selected`)
 * on the source, drawn as a solid line over a soft glow.
 *
 * Theme tokens: --ruter-suitability-<key> (defaults from taxonomy.json),
 *   --ruter-map-highlight, --ruter-map-highlight-width,
 *   --ruter-map-highlight-glow, --ruter-map-highlight-glow-width
 * Events
 *   ruter:feature-click   { feature, properties, lngLat, source }
 *   ruter:feature-select  { id, feature, properties, lngLat, source, reason }
 *                         on every change of the selection after the first
 *                         render, by a click or from code; feature,
 *                         properties and lngLat are null unless by a click,
 *                         id is null when cleared. reason: "feature-press"
 *                         (a click), "imperative-action" (.select(),
 *                         .clearSelection()) or "none" (the `selected`
 *                         attribute or property written). Not cancelable.
 */
export class RuterTaxonomyLayer extends RuterOverlay {
  static properties = {
    tiles: { type: String },
    sourceLayer: { type: String, attribute: "source-layer" },
    mode: { type: String },
    property: { type: String },
    hide: { type: String },
    widthBy: { type: String, attribute: "width-by" },
    minZoom: { type: Number, attribute: "min-zoom" },
    interactive: { type: Boolean },
    interactiveMinZoom: { type: Number, attribute: "interactive-min-zoom" },
    selected: { reflect: true, converter: idConverter },
    // Always an update, so an app may hand back the same array it changed.
    filter: { attribute: false, hasChanged: () => true }
  }

  #hovered = null
  #clicked = null // the click behind the next selection change
  #reason = null // and its reason; null for an attribute or property write
  #settled = false

  constructor() {
    super()
    this.sourceLayer = "public.roadtaxonomy_tiles"
    this.mode = "cycling"
    this.widthBy = "traffic"
    this.minZoom = 6
    this.interactiveMinZoom = 10
  }

  get lineId() {
    return `${this.uid}-line`
  }

  #ids() {
    const [line, glow, highlight, hit] = ["line", "glow", "highlight", "hit"].map((p) => `${this.uid}-${p}`)
    return { line, glow, highlight, hit }
  }

  // Bottom to top
  layerIds() {
    return Object.values(this.#ids())
  }

  clickLayerId() {
    return this.#ids().hit
  }

  get valueProperty() {
    return this.property || modeProperty(this.mode)
  }

  select(id) {
    this.#select(id ?? null, "imperative-action")
  }

  clearSelection() {
    this.#select(null, "imperative-action")
  }

  // An unchanged selection fires nothing, so the reason (and click) would
  // otherwise linger for the next change.
  #select(id, reason, clicked = null) {
    if (id === (this.selected ?? null)) return
    this.#reason = reason
    this.#clicked = clicked
    this.selected = id
  }

  addLayers(map, beforeId) {
    if (!this.tiles) return
    const { line, glow, highlight, hit } = this.#ids()
    map.addSource(this.sourceId, { type: "vector", tiles: [this.tiles], minzoom: 0, maxzoom: 22 })
    const filter = this.#filter()
    const layer = (id, paint, minzoom = this.minZoom) => ({
      id,
      type: "line",
      source: this.sourceId,
      "source-layer": this.sourceLayer,
      minzoom,
      layout: { "line-cap": "round", "line-join": "round" },
      paint,
      ...(filter ? { filter } : {})
    })
    map.addLayer(layer(line, this.#paint()), beforeId)
    map.addLayer(layer(glow, { "line-opacity": ["case", ACTIVE, 1, 0] }), beforeId)
    map.addLayer(layer(highlight, { "line-opacity": ["case", ACTIVE, 1, 0] }), beforeId)
    map.addLayer(layer(hit, { "line-color": "#000", "line-opacity": 0, "line-width": HIT_WIDTH }, this.#hitMinZoom()), beforeId)
    this.#applyHighlightTheme(map)

    // Feature state went with the old source
    this.#hovered = null
    if (this.selected != null) this.#setState(this.selected, { selected: true })
  }

  applyTheme(map) {
    if (!map?.getLayer(this.lineId)) return
    map.setPaintProperty(this.lineId, "line-color", this.#colorExpression())
    this.#applyHighlightTheme(map)
  }

  wireMap(map) {
    const { hit } = this.#ids()
    map.on("mousemove", hit, (e) => this.#setHover(this.#takesInput() ? featureId(e.features?.[0]) : null))
    map.on("mouseleave", hit, () => this.#setHover(null))
    map.on("click", hit, (e) => {
      if (!this.#takesInput()) return
      const feature = e.features?.[0]
      const id = featureId(feature)
      if (id == null) return
      this.#select(id, "feature-press", { feature, properties: feature.properties ?? {}, lngLat: e.lngLat })
    })
  }

  updated(changed) {
    if (changed.has("selected")) this.#selectionChanged(changed.get("selected"))
    this.#settled = true

    const map = this.map
    if (!map) return
    if (changed.has("tiles") || changed.has("sourceLayer") || changed.has("minZoom")) {
      this.reattach()
      return
    }
    const ids = this.#ids()
    if (!map.getLayer(ids.line)) return
    if (changed.has("mode") || changed.has("property") || changed.has("widthBy")) {
      for (const [key, value] of Object.entries(this.#paint())) map.setPaintProperty(ids.line, key, value)
    }
    if (["mode", "property", "hide", "filter"].some((k) => changed.has(k))) {
      const filter = this.#filter()
      for (const id of this.layerIds()) map.setFilter(id, filter)
    }
    if (changed.has("interactive") || changed.has("interactiveMinZoom")) {
      map.setLayerZoomRange(ids.hit, this.#hitMinZoom(), 24)
      if (!this.interactive) this.#setHover(null)
    }
  }

  #takesInput() {
    return this.interactive && !this.hasAttribute("inert")
  }

  // The hit area only exists where the layer takes clicks, so below
  // interactive-min-zoom there's no cursor, hover or click at all.
  #hitMinZoom() {
    return this.interactive ? Math.max(this.minZoom, this.interactiveMinZoom ?? 0) : this.minZoom
  }

  #selectionChanged(previous) {
    if (previous != null) this.#setState(previous, { selected: false })
    if (this.selected != null) this.#setState(this.selected, { selected: true })
    const clicked = this.#clicked
    const reason = this.#reason ?? "none"
    this.#clicked = null
    this.#reason = null
    if (!this.#settled) return
    this.dispatchEvent(
      new CustomEvent("ruter:feature-select", {
        bubbles: true,
        composed: true,
        detail: {
          id: this.selected ?? null,
          feature: clicked?.feature ?? null,
          properties: clicked?.properties ?? null,
          lngLat: clicked?.lngLat ?? null,
          source: this,
          reason
        }
      })
    )
  }

  #setHover(id) {
    if (id === this.#hovered) return
    if (this.#hovered != null) this.#setState(this.#hovered, { hover: false })
    this.#hovered = id
    if (id != null) this.#setState(id, { hover: true })
  }

  #setState(id, state) {
    const map = this.map
    if (!map?.getSource(this.sourceId)) return
    map.setFeatureState({ source: this.sourceId, sourceLayer: this.sourceLayer, id }, state)
  }

  #applyHighlightTheme(map) {
    const { glow, highlight } = this.#ids()
    if (!map.getLayer(highlight)) return
    map.setPaintProperty(glow, "line-color", resolveColor(this, "--ruter-map-highlight-glow", "rgba(147, 197, 253, 0.5)"))
    map.setPaintProperty(glow, "line-width", readNumber(this, "--ruter-map-highlight-glow-width", 12))
    map.setPaintProperty(highlight, "line-color", resolveColor(this, "--ruter-map-highlight", "#3b82f6"))
    map.setPaintProperty(highlight, "line-width", readNumber(this, "--ruter-map-highlight-width", 4))
  }

  #colorExpression() {
    return suitabilityColorExpression(this.valueProperty, scaleColors(this, "suitability"))
  }

  // `hide` AND .filter, or null for none.
  #filter() {
    const parts = []
    const hidden = (this.hide || "").split(/\s+/).filter(Boolean)
    if (hidden.length) parts.push(["match", suitabilityKeyExpression(this.valueProperty), hidden, false, true])
    if (this.filter) parts.push(this.filter)
    if (parts.length < 2) return parts[0] ?? null
    return ["all", ...parts]
  }

  // Thin and faint when zoomed out; traffic-weighted from z13.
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
