// Map paint is set from JavaScript, so map components read their colours and
// sizes from CSS custom properties. That keeps every theme pure CSS.

import { entries, getScale } from "./taxonomy.js"

export function readToken(el, name) {
  return getComputedStyle(el).getPropertyValue(name).trim()
}

export function readNumber(el, name, fallback) {
  const n = parseFloat(readToken(el, name))
  return Number.isFinite(n) ? n : fallback
}

// Normalise any CSS colour (var(), color-mix(), oklch(), named…) into an
// rgba() string MapLibre can parse: the browser resolves it on a probe
// element, then a 1px canvas rasterises it to sRGB.
let ctx = null
const rgbaCache = new Map()

export function resolveColor(el, name, fallback) {
  const raw = readToken(el, name)
  if (!raw) return fallback
  if (rgbaCache.has(raw)) return rgbaCache.get(raw) ?? fallback

  const probe = document.createElement("span")
  probe.style.cssText = "position:absolute;width:0;height:0;overflow:hidden;visibility:hidden"
  probe.style.color = `var(${name})`
  el.append(probe)
  const computed = getComputedStyle(probe).color
  probe.remove()

  ctx ??= Object.assign(document.createElement("canvas"), { width: 1, height: 1 })
    .getContext("2d", { willReadFrequently: true })
  ctx.clearRect(0, 0, 1, 1)
  ctx.fillStyle = "#010203"
  ctx.fillStyle = computed
  let result = null
  if (ctx.fillStyle !== "#010203" || computed === "rgb(1, 2, 3)") {
    ctx.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data
    result = `rgba(${r}, ${g}, ${b}, ${+(a / 255).toFixed(3)})`
  }
  rgbaCache.set(raw, result)
  return result ?? fallback
}

// key -> colour for a taxonomy scale, honouring --ruter-<scale>-<key> overrides.
export function scaleColors(el, scaleName) {
  const scale = getScale(scaleName)
  const colors = {}
  const all = [...entries(scaleName), ...(scale.missing ? [scale.missing] : [])]
  for (const entry of all) {
    if (entry.color) colors[entry.key] = resolveColor(el, `--ruter-${scaleName}-${entry.key}`, entry.color)
  }
  return colors
}

// One shared observer: theme switches are class / style / data-theme / lang changes
// somewhere above the components. Mutations inside the components themselves
// (MapLibre's canvas, legend swatches) are ignored.
const listeners = new Set()
let observer = null
let frame = 0

function notify() {
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(() => {
    rgbaCache.clear()
    for (const fn of listeners) fn()
  })
}

export function refreshTheme() {
  notify()
}

export function onThemeChange(fn) {
  listeners.add(fn)
  if (!observer) {
    observer = new MutationObserver((records) => {
      const relevant = records.some((r) => {
        const host = r.target.closest?.("ruter-map, ruter-legend")
        return !host || host === r.target
      })
      if (relevant) notify()
    })
    observer.observe(document.documentElement, {
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "style", "data-theme", "lang"]
    })
  }
  return () => listeners.delete(fn)
}
