import { RuterMapControl, zoomBy } from "./ruter-map-control.js"

const LABEL = { da: "Zoom ud", en: "Zoom out", de: "Verkleinern" }

/**
 * <ruter-map-zoom-out> — zooms the map out one level. Disabled at the map's
 * minimum zoom. Place it in a <ruter-map-controls>, usually in a
 * <ruter-button-group orientation="vertical"> with <ruter-map-zoom-in>.
 *
 * Attributes: label (default by lang: "Zoom ud" / "Zoom out")
 * Parts: button, icon (minus)
 * State: data-disabled while disabled
 */
export class RuterMapZoomOut extends RuterMapControl {
  mapConnected() {
    this.listen("zoom", () => this.requestUpdate())
  }

  render() {
    const map = this.map
    return this.renderButton({
      icon: "minus",
      label: this.text(LABEL),
      disabled: !map || map.getZoom() <= map.getMinZoom(),
      onClick: () => this.map && zoomBy(this.map, -1)
    })
  }
}
