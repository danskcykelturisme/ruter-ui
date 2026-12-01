import { expect, test } from "@playwright/test"
import { mount } from "./helpers.js"

// <ruter-map>'s MapLibre options: min-zoom, max-zoom, max-bounds,
// preserve-drawing-buffer and .mapOptions. basemap="none" keeps the map offline.

const MAP_STYLE = 'style="height: 300px; width: 400px"'

test.beforeEach(async ({ page, baseURL }) => {
  await page.route((url) => !url.href.startsWith(baseURL), (route) => route.abort())
})

const limits = (page) =>
  page.evaluate(async () => {
    const el = document.querySelector("ruter-map")
    const map = await el.whenReady()
    await el.updateComplete
    return { min: map.getMinZoom(), max: map.getMaxZoom(), bounds: map.getMaxBounds()?.toArray() ?? null }
  })

test("min-zoom, max-zoom and max-bounds reach the map, and follow changes", async ({ page }) => {
  await mount(
    page,
    `<ruter-map basemap="none" min-zoom="6" max-zoom="18" max-bounds="6,53.5,16,58.5" ${MAP_STYLE}></ruter-map>`,
    { maplibre: true }
  )
  expect(await limits(page)).toEqual({ min: 6, max: 18, bounds: [[6, 53.5], [16, 58.5]] })

  await page.evaluate(() => {
    const el = document.querySelector("ruter-map")
    el.setAttribute("min-zoom", "7")
    el.setAttribute("max-bounds", "8,54,13,58")
    el.removeAttribute("max-zoom")
  })
  expect(await limits(page)).toMatchObject({ min: 7, bounds: [[8, 54], [13, 58]] })
  expect((await limits(page)).max).not.toBe(18)

  await page.evaluate(() => {
    const el = document.querySelector("ruter-map")
    el.removeAttribute("min-zoom")
    el.removeAttribute("max-bounds")
  })
  // MapLibre's own defaults
  const defaults = await page.evaluate(() => {
    const map = new maplibregl.Map({ container: document.createElement("div"), style: { version: 8, sources: {}, layers: [] } })
    const result = { min: map.getMinZoom(), max: map.getMaxZoom() }
    map.remove()
    return result
  })
  expect(await limits(page)).toEqual({ ...defaults, bounds: null })
})

test("the view stays inside max-bounds and the zoom limits", async ({ page }) => {
  await mount(
    page,
    `<ruter-map basemap="none" center="0,0" zoom="3" min-zoom="6" max-bounds="6,53.5,16,58.5" ${MAP_STYLE}></ruter-map>`,
    { maplibre: true }
  )
  const view = await page.evaluate(async () => {
    const map = await document.querySelector("ruter-map").whenReady()
    return { zoom: map.getZoom(), center: map.getCenter().toArray() }
  })
  expect(view.zoom).toBeGreaterThanOrEqual(6)
  expect(view.center[0]).toBeGreaterThanOrEqual(6)
  expect(view.center[1]).toBeGreaterThanOrEqual(53.5)
})

test("an unparseable max-bounds warns and is ignored", async ({ page }) => {
  const warnings = []
  page.on("console", (msg) => msg.type() === "warning" && warnings.push(msg.text()))
  await mount(page, `<ruter-map basemap="none" max-bounds="Denmark" ${MAP_STYLE}></ruter-map>`, { maplibre: true })
  expect((await limits(page)).bounds).toBe(null)
  expect(warnings.some((w) => w.includes('max-bounds="Denmark"'))).toBe(true)
})

test(".mapOptions set before the map connects is passed to MapLibre; attributes win", async ({ page }) => {
  await mount(page, "", { maplibre: true })
  const result = await page.evaluate(async () => {
    const el = document.createElement("ruter-map")
    el.setAttribute("basemap", "none")
    el.setAttribute("min-zoom", "5")
    el.style.cssText = "height: 300px; width: 400px"
    el.mapOptions = { bearing: 20, minZoom: 3, maxZoom: 10, center: [12, 55], locale: { "NavigationControl.ZoomIn": "In" } }
    document.body.append(el)
    const map = await el.whenReady()
    return {
      bearing: map.getBearing(),
      min: map.getMinZoom(),
      max: map.getMaxZoom(),
      center: map.getCenter().toArray().map((n) => Math.round(n)),
      locale: map._getUIString("NavigationControl.ZoomIn"),
      cooperative: map._getUIString("CooperativeGesturesHandler.MobileHelpText")
    }
  })
  expect(result).toEqual({
    bearing: 20,
    min: 5,
    max: 10,
    center: [12, 55],
    locale: "In",
    cooperative: "Brug to fingre til at flytte kortet"
  })
})

test("preserve-drawing-buffer keeps the canvas after each frame, for print", async ({ page }) => {
  const preserved = (selector) =>
    page.evaluate(async (selector) => {
      const map = await document.querySelector(selector).whenReady()
      return map.painter.context.gl.getContextAttributes().preserveDrawingBuffer
    }, selector)

  await mount(
    page,
    `<ruter-map id="print" basemap="none" preserve-drawing-buffer ${MAP_STYLE}></ruter-map>
     <ruter-map id="plain" basemap="none" ${MAP_STYLE}></ruter-map>`,
    { maplibre: true }
  )
  expect(await preserved("#print")).toBe(true)
  expect(await preserved("#plain")).toBe(false)
})
