import { LitElement, nothing } from "lit"

let counter = 0

/**
 * Base class for elements that draw into the nearest <ruter-map>.
 * Subclasses implement addLayers(map, beforeId) and layerIds(), and may
 * implement applyTheme(map), clickLayerId(), wireMap(map) (more
 * layer-scoped listeners, added once per map, before the click ones) and
 * afterAttach(map) (called once every overlay of the map is attached, e.g.
 * to move layers that must stay on top).
 *
 * clickLayerId()'s features fire ruter:feature-click and show a pointer
 * cursor. With the global `inert` attribute an overlay takes no pointer
 * input: no cursor, no events (still drawn). The cursor the canvas had
 * before (an app's crosshair, say) comes back when the pointer leaves.
 */
export class RuterOverlay extends LitElement {
  #mapEl = null
  #wiredMap = null
  #cursorBefore = null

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
    this.#cursorBefore = null
    this.wireMap?.(map)
    const layerId = this.clickLayerId?.()
    if (!layerId) return
    map.on("click", layerId, (e) => {
      if (this.hasAttribute("inert")) return
      const feature = e.features?.[0]
      this.dispatchEvent(
        new CustomEvent("ruter:feature-click", {
          bubbles: true,
          composed: true,
          detail: { feature, properties: feature?.properties ?? {}, lngLat: e.lngLat, source: this }
        })
      )
    })
    map.on("mouseenter", layerId, () => {
      if (this.hasAttribute("inert") || this.#cursorBefore !== null) return
      const style = map.getCanvas().style
      this.#cursorBefore = style.cursor
      style.cursor = "pointer"
    })
    map.on("mouseleave", layerId, () => {
      if (this.#cursorBefore === null) return
      map.getCanvas().style.cursor = this.#cursorBefore
      this.#cursorBefore = null
    })
  }
}
