import { html, nothing } from "lit"
import { langFor } from "../taxonomy.js"
import { RuterMapControl } from "./ruter-map-control.js"

// As MapLibre's scale control: a round distance that fits in max-width pixels
// across the middle of the map.
function roundNumber(n) {
  const pow10 = 10 ** (`${Math.floor(n)}`.length - 1)
  let d = n / pow10
  d = d >= 10 ? 10 : d >= 5 ? 5 : d >= 3 ? 3 : d >= 2 ? 2 : d >= 1 ? 1 : decimalRound(d)
  return pow10 * d
}

function decimalRound(d) {
  const multiplier = 10 ** Math.ceil(-Math.log(d) / Math.LN10)
  return Math.round(d * multiplier) / multiplier
}

function distance(metres, unit) {
  if (unit === "imperial") {
    const feet = metres * 3.2808
    return feet > 5280 ? [feet / 5280, "mi"] : [feet, "ft"]
  }
  if (unit === "nautical") return [metres / 1852, "nm"]
  return metres >= 1000 ? [metres / 1000, "km"] : [metres, "m"]
}

/**
 * <ruter-map-scale> — a scale bar: a round distance, drawn to scale across
 * the middle of the map.
 *
 * Attributes
 *   unit       metric | imperial | nautical   default metric
 *   max-width  the bar's longest length in px  default 100
 *
 * Parts: bar (its width is set inline), label ("500 m", in the page's number format)
 */
export class RuterMapScale extends RuterMapControl {
  static properties = {
    unit: { type: String },
    maxWidth: { type: Number, attribute: "max-width" }
  }

  constructor() {
    super()
    this.unit = "metric"
    this.maxWidth = 100
  }

  mapConnected() {
    this.listen("move", () => this.requestUpdate())
    this.listen("resize", () => this.requestUpdate())
  }

  render() {
    const map = this.map
    if (!map) return nothing
    const y = map.getContainer().clientHeight / 2
    const metres = map.unproject([0, y]).distanceTo(map.unproject([this.maxWidth, y]))
    if (!Number.isFinite(metres) || metres <= 0) return nothing
    const [longest, unit] = distance(metres, this.unit)
    const shown = roundNumber(longest)
    const width = Math.round(this.maxWidth * (shown / longest))
    return html`<div data-part="bar" style="width: ${width}px">
      <span data-part="label">${shown.toLocaleString(langFor(this))} ${unit}</span>
    </div>`
  }
}
