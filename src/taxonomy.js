import taxonomy from "./data/taxonomy.json" with { type: "json" }

export { taxonomy }

const FALLBACK_LANG = "en"

export function normalizeLang(lang) {
  return (lang || "").toLowerCase().split(/[-_]/)[0] || "da"
}

// Language for an element: its own lang, the nearest ancestor's, then the document's.
export function langFor(el) {
  return normalizeLang(el.closest?.("[lang]")?.lang || document.documentElement.lang)
}

export function t(labels, lang) {
  if (!labels) return ""
  return labels[normalizeLang(lang)] ?? labels[FALLBACK_LANG] ?? Object.values(labels)[0] ?? ""
}

export function getScale(name) {
  const scale = taxonomy.scales[name]
  if (!scale) throw new Error(`ruter-ui: unknown taxonomy scale "${name}"`)
  return scale
}

// The entries of a scale in display order (steps for step/width scales, items for categories).
export function entries(name) {
  const scale = getScale(name)
  return scale.steps || scale.items || []
}

export function modeProperty(mode) {
  return taxonomy.modes[mode]?.property || mode
}

// MapLibre expression that turns a numeric suitability value into its step key.
export function suitabilityKeyExpression(property) {
  const scale = getScale("suitability")
  const expr = ["step", ["coalesce", ["get", property], 0], scale.missing.key]
  for (const step of scale.steps) expr.push(step.from, step.key)
  return expr
}

// MapLibre expression: suitability value -> colour, given a key -> colour map.
export function suitabilityColorExpression(property, colors) {
  const scale = getScale("suitability")
  const expr = ["step", ["coalesce", ["get", property], 0], colors[scale.missing.key]]
  for (const step of scale.steps) expr.push(step.from, colors[step.key])
  return expr
}

// MapLibre expression: traffic volume -> base line width.
export function trafficWidthExpression() {
  const scale = getScale("traffic")
  const [first, ...rest] = scale.steps
  const expr = ["step", ["coalesce", ["get", scale.property], 0], first.width]
  for (const step of rest) expr.push(step.from, step.width)
  return expr
}
