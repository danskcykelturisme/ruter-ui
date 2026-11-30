import { LitElement, nothing } from "lit"

let counter = 0

/**
 * Base class for elements that draw into the nearest <ruter-map>.
 * Subclasses implement addLayers(map, beforeId) and layerIds(), and may
 * implement applyTheme(map) and clickLayerId().
 */
export class RuterOverlay extends LitElement {
  #mapEl = null
  #wiredMap = null

  constructor() {
    super()
    this.uid = `ruter-${++counter}`
  }

  createRenderRoot() {
    return this
  }

  render() {
    return nothing
  }

  get sourceId() {
    return `${this.uid}-source`
  }

  async connectedCallback() {
    super.connectedCallback()
    await customElements.whenDefined("ruter-map")
    this.#mapEl = this.closest("ruter-map")
    if (!this.#mapEl) {
      console.warn(`<${this.localName}> must be placed inside <ruter-map>`)
      return
    }
    this.#mapEl.registerOverlay(this)
  }

  disconnectedCallback() {
    super.disconnectedCallback()
    this.#mapEl?.unregisterOverlay(this)
    this.#mapEl = null
  }

  get map() {
    return this.#mapEl?.map ?? null
  }

  get attached() {
    return !!this.map?.getSource(this.sourceId)
  }

  // Idempotent: the map calls this on every style load.
  attach(map) {
    if (!map.getSource(this.sourceId)) this.addLayers(map, this.#mapEl.labelAnchor())
    this.#wire(map)
  }

  detach(map) {
    for (const id of this.layerIds()) if (map.getLayer(id)) map.removeLayer(id)
    if (map.getSource(this.sourceId)) map.removeSource(this.sourceId)
  }

  reattach() {
    if (!this.map) return
    this.detach(this.map)
    this.attach(this.map)
  }

  // Layer-scoped listeners survive style reloads, so wire them once per map.
  #wire(map) {
    if (this.#wiredMap === map) return
    this.#wiredMap = map
    const layerId = this.clickLayerId?.()
    if (!layerId) return
    map.on("click", layerId, (e) => {
      const feature = e.features?.[0]
      this.dispatchEvent(
        new CustomEvent("ruter:feature-click", {
          bubbles: true,
          composed: true,
          detail: { feature, properties: feature?.properties ?? {}, lngLat: e.lngLat, source: this }
        })
      )
    })
    map.on("mouseenter", layerId, () => (map.getCanvas().style.cursor = "pointer"))
    map.on("mouseleave", layerId, () => (map.getCanvas().style.cursor = ""))
  }
}
