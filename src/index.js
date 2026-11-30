import { RuterMap } from "./elements/ruter-map.js"
import { RuterTaxonomyLayer } from "./elements/ruter-taxonomy-layer.js"
import { RuterRouteLine } from "./elements/ruter-route-line.js"
import { RuterLegend } from "./elements/ruter-legend.js"

export { configure } from "./maplibre.js"
export { refreshTheme } from "./theme.js"
export * from "./taxonomy.js"
export { RuterMap, RuterTaxonomyLayer, RuterRouteLine, RuterLegend }

// <ruter-map> first, so overlays find an upgraded parent.
const elements = {
  "ruter-map": RuterMap,
  "ruter-taxonomy-layer": RuterTaxonomyLayer,
  "ruter-route-line": RuterRouteLine,
  "ruter-legend": RuterLegend
}

for (const [name, ctor] of Object.entries(elements)) {
  if (!customElements.get(name)) customElements.define(name, ctor)
}
