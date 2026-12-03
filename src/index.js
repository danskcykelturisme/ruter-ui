import { RuterMap } from "./elements/ruter-map.js"
import { RuterMapZoomIn } from "./elements/ruter-map-zoom-in.js"
import { RuterMapZoomOut } from "./elements/ruter-map-zoom-out.js"
import { RuterMapCompass } from "./elements/ruter-map-compass.js"
import { RuterMapGeolocate } from "./elements/ruter-map-geolocate.js"
import { RuterMapFullscreen } from "./elements/ruter-map-fullscreen.js"
import { RuterMapScale } from "./elements/ruter-map-scale.js"
import { RuterMapAttribution } from "./elements/ruter-map-attribution.js"
import { RuterMapTerrain } from "./elements/ruter-map-terrain.js"
import { RuterMapGlobe } from "./elements/ruter-map-globe.js"
import { RuterMapButton } from "./elements/ruter-map-button.js"
import { RuterTaxonomyLayer } from "./elements/ruter-taxonomy-layer.js"
import { RuterRouteLine } from "./elements/ruter-route-line.js"
import { RuterLegend } from "./elements/ruter-legend.js"
import { RuterAccordion } from "./elements/ruter-accordion.js"
import { RuterDropdownMenu } from "./elements/ruter-dropdown-menu.js"
import { RuterIcon } from "./elements/ruter-icon.js"
import { RuterPanel } from "./elements/ruter-panel.js"
import { RuterToggleGroup } from "./elements/ruter-toggle-group.js"
import { RuterNodeNetworkLayer } from "./elements/ruter-node-network-layer.js"
import { RuterLocationSearch, photonGeocoder } from "./elements/ruter-location-search.js"

export { configure } from "./maplibre.js"
export { refreshTheme } from "./theme.js"
export { photonGeocoder }
export * from "./taxonomy.js"
export {
  RuterMap,
  RuterMapZoomIn,
  RuterMapZoomOut,
  RuterMapCompass,
  RuterMapGeolocate,
  RuterMapFullscreen,
  RuterMapScale,
  RuterMapAttribution,
  RuterMapTerrain,
  RuterMapGlobe,
  RuterMapButton,
  RuterTaxonomyLayer,
  RuterRouteLine,
  RuterNodeNetworkLayer,
  RuterLegend,
  RuterAccordion,
  RuterDropdownMenu,
  RuterIcon,
  RuterPanel,
  RuterToggleGroup,
  RuterLocationSearch
}

// <ruter-map> first, so overlays and controls find an upgraded parent.
// <ruter-map-controls>, <ruter-badge>, <ruter-button>, <ruter-button-group>, <ruter-card>, <ruter-pills> and <ruter-select> are CSS-only and need no registration.
const elements = {
  "ruter-map": RuterMap,
  "ruter-map-zoom-in": RuterMapZoomIn,
  "ruter-map-zoom-out": RuterMapZoomOut,
  "ruter-map-compass": RuterMapCompass,
  "ruter-map-geolocate": RuterMapGeolocate,
  "ruter-map-fullscreen": RuterMapFullscreen,
  "ruter-map-scale": RuterMapScale,
  "ruter-map-attribution": RuterMapAttribution,
  "ruter-map-terrain": RuterMapTerrain,
  "ruter-map-globe": RuterMapGlobe,
  "ruter-map-button": RuterMapButton,
  "ruter-taxonomy-layer": RuterTaxonomyLayer,
  "ruter-route-line": RuterRouteLine,
  "ruter-node-network-layer": RuterNodeNetworkLayer,
  "ruter-legend": RuterLegend,
  "ruter-accordion": RuterAccordion,
  "ruter-dropdown-menu": RuterDropdownMenu,
  "ruter-icon": RuterIcon,
  "ruter-panel": RuterPanel,
  "ruter-toggle-group": RuterToggleGroup,
  "ruter-location-search": RuterLocationSearch
}

for (const [name, ctor] of Object.entries(elements)) {
  if (!customElements.get(name)) customElements.define(name, ctor)
}

// iOS Safari shows :active on a tap only on a page that listens for touches,
// and the theme's controls show their press with :active.
document.addEventListener("touchstart", () => {}, { passive: true })
