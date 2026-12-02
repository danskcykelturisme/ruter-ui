import { RuterMapControl } from "./ruter-map-control.js"

const LABEL = { da: "Drej mod nord", en: "Reset bearing to north", de: "Nach Norden ausrichten" }

/**
 * <ruter-map-compass> — a needle that points north as the map rotates; a
 * click turns the map back to north.
 *
 * Attributes: label (default by lang: "Drej mod nord" / "Reset bearing to north")
 * Parts: button, icon (navigation-2, rotated with the map)
 * State: data-state="north|rotated"; data-disabled while disabled (no map yet)
 */
export class RuterMapCompass extends RuterMapControl {
  mapConnected() {
    this.listen("rotate", () => this.requestUpdate())
  }

  render() {
    const bearing = this.map?.getBearing() ?? 0
    this.setState(Math.abs(bearing) < 0.01 ? "north" : "rotated")
    return this.renderButton({
      icon: "navigation-2",
      label: this.text(LABEL),
      iconStyle: `rotate: ${-bearing}deg`,
      onClick: () => this.map?.resetNorth()
    })
  }
}
