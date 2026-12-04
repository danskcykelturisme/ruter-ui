import { RuterOverlay } from "./ruter-overlay.js"
import { readNumber, readToken, resolveColor } from "../theme.js"
import { getMaplibre } from "../maplibre.js"

const EMPTY = { type: "FeatureCollection", features: [] }

// Half of the 44 × 44 px touch target (WCAG 2.5.5) around a tap
const TOUCH_SLOP = 22
// A mouse is precise: a few pixels around the pointer
const MOUSE_SLOP = 3

// selected="123 456": OSM ids are numbers; other text stays text.
const asId = (token) => (/^-?\d+$/.test(token) ? Number(token) : token)

/**
 * <ruter-node-network-layer> — a cycle node network (knudepunktsnetværk,
 * Knotenpunktnetz): the routes between numbered nodes as lines, and the nodes
 * as numbered circles a rider can click to plan a trip.
 *
 * The data is one GeoJSON FeatureCollection (WGS 84):
 *   nodes   Point features, properties { kind: "node", id, ref, state }:
 *           id the OSM node id (a number), ref the number on the sign (text)
 *   routes  LineString features, properties { kind: "route", id, from, to,
 *           ref, length_m, state, oneway }
 * Other properties are kept. Proposed routes (state "proposed") are drawn
 * like the others.
 *
 * Attributes / properties
 *   src            URL of the GeoJSON document
 *   .data          the GeoJSON object (instead of src). Every assignment
 *                  redraws, even of the same object changed in place.
 *   node-min-zoom  zoom from which the nodes show     default 12 (a town)
 *                  Below it the map shows only the lines, and the selected nodes.
 *   selected       space-separated OSM ids of the selected nodes (reflects).
 *                  They're drawn in the accent, at every zoom, over the others.
 *   inert          (global attribute) no pointer input: no cursor, no events
 *
 * Properties / methods
 *   .geojson       the data drawn (from .data or src)
 *   .selectedIds   the selected ids as an array (numbers where numeric)
 *   .nodesInView() the node features inside the map's bounds, at or above
 *                  node-min-zoom (else []), sorted by number then id: what a
 *                  rider sees and can click, e.g. for adding a node by its
 *                  number from the keyboard
 *
 * Nodes are drawn as images the layer paints itself, in the theme's font, so
 * they need no glyphs from the basemap. They sit above the basemap labels
 * (they're what you click); the lines go beneath the labels like other
 * overlays. A click within 3px of a node picks it, a tap within 22px (a
 * 44 × 44 px target on touch screens); the nearest node wins.
 *
 * Theme tokens: --ruter-node-line, --ruter-node-line-width,
 *   --ruter-node-radius, --ruter-node-stroke-width, --ruter-node-fill,
 *   --ruter-node-stroke, --ruter-node-text, --ruter-node-selected-fill,
 *   --ruter-node-selected-stroke, --ruter-node-selected-text
 * Events
 *   ruter:feature-click         { feature, properties, lngLat, source, kind: "node", id, ref }
 *                               on a click or tap on a node; lngLat is the node's
 *   ruter:nodes-in-view-change  { nodes }  after the map moves or the data
 *                               changes, when the nodes in view are different
 */
export class RuterNodeNetworkLayer extends RuterOverlay {
  static properties = {
    src: { type: String },
    // Always an update, so an app may hand back the same object it changed.
    data: { attribute: false, hasChanged: () => true },
    nodeMinZoom: { type: Number, attribute: "node-min-zoom" },
    selected: { type: String, reflect: true }
  }

  #loaded = null
  #images = new Set() // image ids painted into the current map
  #cursorBefore = null
  #inViewKey = null
  #moveTimer = 0

  constructor() {
    super()
    this.nodeMinZoom = 12
    // Images painted before the theme's font loaded use a fallback: repaint
    document.fonts?.ready.then(() => this.#repaintImages())
  }

  #ids() {
    const [routes, nodes, selected] = ["routes", "nodes", "selected"].map((p) => `${this.uid}-${p}`)
    return { routes, nodes, selected }
  }

  // Bottom to top
  layerIds() {
    return Object.values(this.#ids())
  }

  get geojson() {
    return this.data || this.#loaded || EMPTY
  }

  get selectedIds() {
    return (this.selected || "").split(/\s+/).filter(Boolean).map(asId)
  }

  addLayers(map, beforeId) {
    const { routes, nodes, selected } = this.#ids()
    this.#images.clear()
    this.#addImages(map)
    map.addSource(this.sourceId, { type: "geojson", data: this.geojson })
    map.addLayer(
      {
        id: routes,
        type: "line",
        source: this.sourceId,
        filter: ["==", ["get", "kind"], "route"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {}
      },
      beforeId
    )
    const symbol = (id, variant, minzoom) => ({
      id,
      type: "symbol",
      source: this.sourceId,
      minzoom,
      layout: {
        "icon-image": ["concat", `${this.uid}-${variant}-`, ["to-string", ["get", "ref"]]],
        "icon-allow-overlap": true,
        "icon-ignore-placement": true,
        "icon-padding": 0
      }
    })
    // Above everything: the nodes are what a rider clicks
    map.addLayer({ ...symbol(nodes, "n", this.nodeMinZoom), filter: this.#nodeFilter(false) })
    map.addLayer({ ...symbol(selected, "s", 0), filter: this.#nodeFilter(true) })
    this.applyTheme(map)
  }

  // Called by <ruter-map> once every overlay is attached: the nodes go on
  // top, over later overlays (a planned route) and the basemap labels.
  afterAttach(map) {
    const { nodes, selected } = this.#ids()
    for (const id of [nodes, selected]) if (map.getLayer(id)) map.moveLayer(id)
  }

  detach(map) {
    super.detach(map)
    for (const id of this.#images) if (map.hasImage(id)) map.removeImage(id)
    this.#images.clear()
  }

  #nodeFilter(selected) {
    const isNode = ["==", ["get", "kind"], "node"]
    const inSelection = ["in", ["get", "id"], ["literal", this.selectedIds]]
    return ["all", isNode, selected ? inSelection : ["!", inSelection]]
  }

  applyTheme(map) {
    const { routes } = this.#ids()
    if (!map?.getLayer(routes)) return
    const width = readNumber(this, "--ruter-node-line-width", 3)
    map.setPaintProperty(routes, "line-color", resolveColor(this, "--ruter-node-line", "#7d8a81"))
    map.setPaintProperty(routes, "line-width", ["interpolate", ["linear"], ["zoom"], 6, width * 0.5, 10, width, 15, width * 1.5])
    this.#repaintImages()
  }

  wireMap(map) {
    map.on("click", (e) => {
      if (this.hasAttribute("inert")) return
      const hit = this.#nodeAt(map, e.point, e.originalEvent)
      if (!hit) return
      // The node as in the data: rendered geometry is rounded to the tile grid
      const feature = this.#nodeById(hit.properties.id) ?? hit
      const { id, ref } = feature.properties
      this.dispatchEvent(
        new CustomEvent("ruter:feature-click", {
          bubbles: true,
          composed: true,
          detail: {
            feature,
            properties: feature.properties,
            lngLat: new (getMaplibre().LngLat)(...feature.geometry.coordinates),
            source: this,
            kind: "node",
            id,
            ref: ref == null ? ref : String(ref)
          }
        })
      )
    })
    map.on("mousemove", (e) => {
      const over = !this.hasAttribute("inert") && !!this.#nodeAt(map, e.point, e.originalEvent)
      const style = map.getCanvas().style
      if (over && this.#cursorBefore === null) {
        this.#cursorBefore = style.cursor
        style.cursor = "pointer"
      } else if (!over && this.#cursorBefore !== null) {
        style.cursor = this.#cursorBefore
        this.#cursorBefore = null
      }
    })
    map.on("moveend", () => {
      clearTimeout(this.#moveTimer)
      this.#moveTimer = setTimeout(() => this.#emitInView(), 100)
    })
  }

  #nodeById(id) {
    return this.geojson.features?.find((f) => f.properties?.kind === "node" && f.properties.id === id) ?? null
  }

  // The node drawn nearest the point, within the slop of the pointer type
  #nodeAt(map, point, event) {
    const { nodes, selected } = this.#ids()
    const layers = [nodes, selected].filter((id) => map.getLayer(id))
    if (!layers.length) return null
    const coarse = event?.pointerType === "touch" || (event?.pointerType == null && matchMedia("(pointer: coarse)").matches)
    const slop = coarse ? TOUCH_SLOP : MOUSE_SLOP
    const box = [
      [point.x - slop, point.y - slop],
      [point.x + slop, point.y + slop]
    ]
    let best = null
    let bestDistance = Infinity
    for (const feature of map.queryRenderedFeatures(box, { layers })) {
      const p = map.project(feature.geometry.coordinates)
      const distance = Math.hypot(p.x - point.x, p.y - point.y)
      if (distance < bestDistance) {
        best = feature
        bestDistance = distance
      }
    }
    return best
  }

  // Every number in the data, plain and selected, painted before the layers
  // need them (MapLibre 6 wants images there at layout time)
  #addImages(map) {
    const refs = new Set()
    for (const f of this.geojson.features ?? []) {
      if (f.properties?.kind === "node" && f.properties.ref != null) refs.add(String(f.properties.ref))
    }
    for (const ref of refs) {
      this.#addImage(map, `${this.uid}-n-${ref}`, false, ref)
      this.#addImage(map, `${this.uid}-s-${ref}`, true, ref)
    }
  }

  // A node: a circle (a pill for long numbers) with its number, painted
  // at the screen's pixel ratio.
  #addImage(map, id, selected, ref) {
    if (map.hasImage(id)) return
    const ratio = Math.max(1, Math.ceil(globalThis.devicePixelRatio || 1))
    const radius = readNumber(this, "--ruter-node-radius", 11)
    const stroke = readNumber(this, "--ruter-node-stroke-width", 2)
    const prefix = selected ? "--ruter-node-selected" : "--ruter-node"
    const fill = resolveColor(this, `${prefix}-fill`, selected ? "#17724b" : "#ffffff")
    const strokeColor = resolveColor(this, `${prefix}-stroke`, selected ? "#ffffff" : "#47594e")
    const text = resolveColor(this, `${prefix}-text`, selected ? "#ffffff" : "#12291d")
    const family = readToken(this, "--ruter-font") || "sans-serif"
    const fontSize = Math.round(radius * 1.05)
    const font = `700 ${fontSize * ratio}px ${family}`

    const canvas = document.createElement("canvas")
    const ctx = canvas.getContext("2d")
    ctx.font = font
    const textWidth = ctx.measureText(ref).width / ratio
    const height = (radius + stroke) * 2
    const width = Math.max(height, Math.ceil(textWidth + radius + stroke * 2))
    canvas.width = width * ratio
    canvas.height = height * ratio

    ctx.scale(ratio, ratio)
    const r = radius
    ctx.beginPath()
    ctx.roundRect(stroke, stroke, width - stroke * 2, height - stroke * 2, r)
    ctx.fillStyle = fill
    ctx.fill()
    ctx.lineWidth = stroke
    ctx.strokeStyle = strokeColor
    ctx.stroke()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.font = font
    ctx.fillStyle = text
    ctx.textAlign = "center"
    ctx.textBaseline = "middle"
    // Most fonts sit a little high on "middle"; nudge the digits down
    ctx.fillText(ref, (width * ratio) / 2, (height * ratio) / 2 + fontSize * ratio * 0.06)

    const data = ctx.getImageData(0, 0, canvas.width, canvas.height)
    map.addImage(id, { width: canvas.width, height: canvas.height, data: data.data }, { pixelRatio: ratio })
    this.#images.add(id)
  }

  // Theme or font changed: paint every node again
  #repaintImages() {
    const map = this.map
    if (!map) return
    for (const id of [...this.#images]) {
      if (map.hasImage(id)) map.removeImage(id)
      this.#images.delete(id)
      const match = /^-([ns])-(.*)$/.exec(id.slice(this.uid.length))
      if (match) this.#addImage(map, id, match[1] === "s", match[2])
    }
  }

  nodesInView() {
    const map = this.map
    if (!map || map.getZoom() < this.nodeMinZoom) return []
    const bounds = map.getBounds()
    return this.geojson.features
      .filter((f) => f.properties?.kind === "node" && f.geometry?.type === "Point" && bounds.contains(f.geometry.coordinates))
      .sort((a, b) => {
        const byRef = String(a.properties.ref).localeCompare(String(b.properties.ref), undefined, { numeric: true })
        return byRef || String(a.properties.id).localeCompare(String(b.properties.id), undefined, { numeric: true })
      })
  }

  #emitInView() {
    if (!this.map) return
    const nodes = this.nodesInView()
    const key = nodes.map((n) => n.properties.id).join(" ")
    if (key === this.#inViewKey) return
    this.#inViewKey = key
    this.dispatchEvent(new CustomEvent("ruter:nodes-in-view-change", { bubbles: true, composed: true, detail: { nodes } }))
  }

  async updated(changed) {
    if (changed.has("src") && this.src) {
      const src = this.src
      const response = await fetch(src)
      if (src !== this.src) return
      this.#loaded = await response.json()
    }
    if (changed.has("src") || changed.has("data")) await this.#push()
    const map = this.map
    if (!map) return
    const { nodes, selected } = this.#ids()
    if (changed.has("selected") && map.getLayer(nodes)) {
      map.setFilter(nodes, this.#nodeFilter(false))
      map.setFilter(selected, this.#nodeFilter(true))
    }
    if (changed.has("nodeMinZoom") && changed.get("nodeMinZoom") !== undefined && map.getLayer(nodes)) {
      map.setLayerZoomRange(nodes, this.nodeMinZoom, 24)
      this.#emitInView()
    }
  }

  async #push() {
    const mapEl = this.closest("ruter-map")
    if (!mapEl) return
    await mapEl.whenReady()
    if (!mapEl.map.getSource(this.sourceId)) return
    this.#addImages(mapEl.map)
    mapEl.map.getSource(this.sourceId).setData(this.geojson)
    this.#emitInView()
  }
}
