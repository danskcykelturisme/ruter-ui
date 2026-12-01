import { RuterMap } from "./elements/ruter-map.js"
import { RuterTaxonomyLayer } from "./elements/ruter-taxonomy-layer.js"
import { RuterRouteLine } from "./elements/ruter-route-line.js"
import { RuterLegend } from "./elements/ruter-legend.js"
import { RuterAccordion } from "./elements/ruter-accordion.js"
import { RuterDropdownMenu } from "./elements/ruter-dropdown-menu.js"
import { RuterIcon } from "./elements/ruter-icon.js"
import { RuterPanel } from "./elements/ruter-panel.js"

export { configure } from "./maplibre.js"
export { refreshTheme } from "./theme.js"
export * from "./taxonomy.js"
export { RuterMap, RuterTaxonomyLayer, RuterRouteLine, RuterLegend, RuterAccordion, RuterDropdownMenu, RuterIcon, RuterPanel }

// <ruter-map> first, so overlays find an upgraded parent.
// <ruter-badge>, <ruter-button>, <ruter-card>, <ruter-pills>, <ruter-select> and <ruter-toggle-group> are CSS-only and need no registration.
const elements = {
  "ruter-map": RuterMap,
  "ruter-taxonomy-layer": RuterTaxonomyLayer,
  "ruter-route-line": RuterRouteLine,
  "ruter-legend": RuterLegend,
  "ruter-accordion": RuterAccordion,
  "ruter-dropdown-menu": RuterDropdownMenu,
  "ruter-icon": RuterIcon,
  "ruter-panel": RuterPanel
}

for (const [name, ctor] of Object.entries(elements)) {
  if (!customElements.get(name)) customElements.define(name, ctor)
}
