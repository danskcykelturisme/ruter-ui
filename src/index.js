import { DctMap } from "./elements/dct-map.js"
import { DctTaxonomyLayer } from "./elements/dct-taxonomy-layer.js"
import { DctRouteLine } from "./elements/dct-route-line.js"
import { DctLegend } from "./elements/dct-legend.js"

export { configure } from "./maplibre.js"
export { refreshTheme } from "./theme.js"
export * from "./taxonomy.js"
export { DctMap, DctTaxonomyLayer, DctRouteLine, DctLegend }

// <dct-map> first, so overlays find an upgraded parent.
const elements = {
  "dct-map": DctMap,
  "dct-taxonomy-layer": DctTaxonomyLayer,
  "dct-route-line": DctRouteLine,
  "dct-legend": DctLegend
}

for (const [name, ctor] of Object.entries(elements)) {
  if (!customElements.get(name)) customElements.define(name, ctor)
}
