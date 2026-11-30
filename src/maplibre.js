// ruter-ui never imports MapLibre itself: each app already loads it its own way
// (lab: importmap ESM, ruter: UMD script tag). Apps either call configure()
// or leave a global `maplibregl` around.

let configured = null

export function configure({ maplibregl } = {}) {
  if (maplibregl) configured = maplibregl
}

export function getMaplibre() {
  const lib = configured || globalThis.maplibregl
  if (!lib) {
    throw new Error(
      "ruter-ui: MapLibre not found. Call configure({ maplibregl }) or load maplibre-gl as a global before using <ruter-map>."
    )
  }
  return lib
}
