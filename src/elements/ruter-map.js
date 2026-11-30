import { LitElement, nothing } from "lit"
import { getMaplibre } from "../maplibre.js"
import { langFor } from "../taxonomy.js"
import { onThemeChange, readToken } from "../theme.js"

const CARTO_STYLE = {
  version: 8,
  sources: {
    carto: {
      type: "raster",
      tiles: [
        "https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png",
        "https://b.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png"
      ],
      tileSize: 256,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &amp; <a href="https://carto.com/attributions">CARTO</a>'
    }
  },
  layers: [{ id: "basemap", type: "raster", source: "carto" }]
}

const DEFAULT_ATTRIBUTION =
  '&copy; <a href="https://cykelturisme.dk" target="_blank" rel="noopener">Dansk Cykelturisme</a>'

function parseLngLat(value, fallback) {
  const parts = String(value ?? "").split(",").map(Number)
  return parts.length === 2 && parts.every(Number.isFinite) ? parts : fallback
}

/**
 * <ruter-map> — a MapLibre map with the shared basemap and controls.
 *
 * Unstyled: it renders one child, [data-part="canvas"], for MapLibre. Overlay
 * elements inside it (<ruter-taxonomy-layer>, <ruter-route-line>) attach
 * themselves, drawn under the basemap labels in DOM order.
 *
 * Attributes
 *   center         "lng,lat"                      default "10.4,56.1" (Denmark)
 *   zoom           number                         default 6.5
 *   basemap        protomaps | carto | none | <style URL>
 *                  default: protomaps when protomaps-key is set, else carto
 *   protomaps-key  Protomaps API key
 *   flavor         Protomaps flavour              default "light"
 *   glyphs         glyph URL template; with --ruter-map-font, labels use that font
 *   controls       space-separated: zoom geolocate fullscreen   default "zoom"
 *   attribution    extra attribution HTML
 *   lang           (inherited) label language for the basemap
 *
 * Properties / methods
 *   .map           the maplibregl.Map (after ruter:map-ready)
 *   .whenReady()   promise resolving to the map once its style has loaded
 *
 * Events
 *   ruter:map-ready  { map }
 */
export class RuterMap extends LitElement {
  static properties = {
    center: { type: String },
    zoom: { type: Number },
    basemap: { type: String },
    protomapsKey: { type: String, attribute: "protomaps-key" },
    flavor: { type: String },
    glyphs: { type: String },
    controls: { type: String },
    attribution: { type: String }
  }

  #overlays = new Set()
  #ready
  #resolveReady
  #styleToken = 0
  #styleLang = null
  #unsubscribeTheme

  constructor() {
    super()
    this.zoom = 6.5
    this.flavor = "light"
    this.controls = "zoom"
    this.map = null
    this.#ready = new Promise((resolve) => (this.#resolveReady = resolve))
  }

  createRenderRoot() {
    return this
  }

  render() {
    return nothing
  }

  whenReady() {
    return this.#ready
  }

  connectedCallback() {
    super.connectedCallback()
    this.#unsubscribeTheme = onThemeChange(() => this.refreshTheme())
    if (!this.map) this.#create()
  }

  disconnectedCallback() {
    super.disconnectedCallback()
    this.#unsubscribeTheme?.()
    // A move (e.g. Turbo permanent elements) reconnects in the same task; only tear down on a real removal.
    queueMicrotask(() => {
      if (this.isConnected || !this.map) return
      this.map.remove()
      this.map = null
      this.querySelector(':scope > [data-part="canvas"]')?.remove()
    })
  }

  updated(changed) {
    if (!this.map) return
    if (changed.has("center") || changed.has("zoom")) {
      this.map.jumpTo({ center: parseLngLat(this.center, this.map.getCenter().toArray()), zoom: this.zoom })
    }
    if (["basemap", "protomapsKey", "flavor", "glyphs"].some((k) => changed.has(k))) {
      this.#loadStyle()
    }
  }

  // Overlays register themselves; the map (re)attaches them on every style load.
  registerOverlay(overlay) {
    this.#overlays.add(overlay)
    if (this.map?.isStyleLoaded()) this.#attachOverlays()
  }

  unregisterOverlay(overlay) {
    this.#overlays.delete(overlay)
    if (this.map) overlay.detach(this.map)
  }

  // First symbol layer: overlays go beneath it so basemap labels stay readable.
  labelAnchor() {
    return this.map?.getStyle()?.layers?.find((l) => l.type === "symbol")?.id
  }

  // Re-read theme tokens and the label language (also called automatically on
  // class / style / data-theme / lang changes above the map).
  refreshTheme() {
    if (this.map && this.#styleLang && this.#styleLang !== langFor(this)) this.#loadStyle()
    for (const overlay of this.#overlays) overlay.applyTheme?.(this.map)
  }

  async #create() {
    const canvas = document.createElement("div")
    canvas.dataset.part = "canvas"
    this.prepend(canvas)

    const token = ++this.#styleToken
    const style = await this.#buildStyle()
    if (token !== this.#styleToken || !this.isConnected) return

    // Resolved after the first await, so apps can configure() right after importing ruter-ui.
    const maplibregl = getMaplibre()
    const map = new maplibregl.Map({
      container: canvas,
      style,
      center: parseLngLat(this.center, [10.4, 56.1]),
      zoom: this.zoom,
      attributionControl: false
    })
    this.map = map

    const controls = new Set((this.controls || "").split(/\s+/).filter(Boolean))
    if (controls.has("zoom")) map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right")
    if (controls.has("geolocate")) {
      map.addControl(new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true } }), "top-right")
    }
    if (controls.has("fullscreen")) map.addControl(new maplibregl.FullscreenControl({ container: this }), "top-right")
    map.addControl(
      new maplibregl.AttributionControl({ compact: true, customAttribution: this.attribution || DEFAULT_ATTRIBUTION }),
      "bottom-right"
    )

    map.on("style.load", () => this.#attachOverlays())
    map.once("load", () => {
      this.#resolveReady(map)
      this.dispatchEvent(new CustomEvent("ruter:map-ready", { bubbles: true, detail: { map } }))
    })
  }

  async #loadStyle() {
    const token = ++this.#styleToken
    const style = await this.#buildStyle()
    if (token !== this.#styleToken || !this.map) return
    // diff: false forces a full reload, so style.load fires and overlays re-attach.
    this.map.setStyle(style, { diff: false })
  }

  async #buildStyle() {
    const basemap = this.basemap || (this.protomapsKey ? "protomaps" : "carto")
    if (basemap === "carto") return structuredClone(CARTO_STYLE)
    if (basemap === "none") return { version: 8, sources: {}, layers: [] }

    this.#styleLang = langFor(this)
    const url =
      basemap === "protomaps"
        ? `https://api.protomaps.com/styles/v5/${this.flavor}/${langFor(this)}.json?key=${this.protomapsKey}`
        : basemap

    try {
      const response = await fetch(url)
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      return this.#applyFont(await response.json())
    } catch (error) {
      console.warn(`ruter-map: basemap "${basemap}" failed (${error.message}); falling back to CARTO`)
      return structuredClone(CARTO_STYLE)
    }
  }

  // Swap label fonts for the theme's map font, when the app serves glyphs for it.
  #applyFont(style) {
    const font = readToken(this, "--ruter-map-font").replace(/^["']|["']$/g, "")
    if (!this.glyphs || !font) return style
    return {
      ...style,
      // MapLibre needs an absolute URL; keep the {fontstack}/{range} placeholders intact.
      glyphs: new URL(this.glyphs, document.baseURI).href.replace(/%7B/gi, "{").replace(/%7D/gi, "}"),
      layers: style.layers.map((layer) =>
        layer.layout?.["text-font"] ? { ...layer, layout: { ...layer.layout, "text-font": [font] } } : layer
      )
    }
  }

  #attachOverlays() {
    const ordered = [...this.#overlays].sort((a, b) =>
      a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1
    )
    for (const overlay of ordered) overlay.attach(this.map)
  }
}
