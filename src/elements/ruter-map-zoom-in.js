import { RuterMapControl, zoomBy } from "./ruter-map-control.js"

const LABEL = { da: "Zoom ind", en: "Zoom in", de: "Vergrößern" }

/**
 * <ruter-map-zoom-in> — zooms the map in one level. Disabled at the map's
 * maximum zoom. Place it in a <ruter-map-controls>, usually in a
 * <ruter-button-group orientation="vertical"> with <ruter-map-zoom-out>.
 *
 * Attributes: label (default by lang: "Zoom ind" / "Zoom in")
 * Parts: button, icon (plus)
 * State: data-disabled while disabled
 */
export class RuterMapZoomIn extends RuterMapControl {
  mapConnected() {
    this.listen("zoom", () => this.requestUpdate())
  }

  render() {
    const map = this.map
    return this.renderButton({
      icon: "plus",
      label: this.text(LABEL),
      disabled: !map || map.getZoom() >= map.getMaxZoom(),
      onClick: () => this.map && zoomBy(this.map, 1)
    })
  }
}
