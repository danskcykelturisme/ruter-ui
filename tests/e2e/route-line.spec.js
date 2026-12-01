import { expect, test } from "@playwright/test"
import { mount } from "./helpers.js"

// <ruter-route-line> with a route of one LineString per edge, each in its own
// colour (lab's colour-by), recoloured in place. The map keeps its drawing
// buffer, so the test reads the pixels a print would get.

const LAT = 55.68
const EDGES = [
  [12.555, 12.565],
  [12.565, 12.575],
  [12.575, 12.585]
]

const route = (colors) => ({
  type: "FeatureCollection",
  features: EDGES.map(([from, to], i) => ({
    type: "Feature",
    geometry: { type: "LineString", coordinates: [[from, LAT], [to, LAT]] },
    properties: { color: colors[i], segment_id: i + 1 }
  }))
})

test.beforeEach(async ({ page, baseURL }) => {
  await page.route((url) => !url.href.startsWith(baseURL), (route) => route.abort())
  await mount(
    page,
    `<ruter-map basemap="none" controls="" center="12.57,55.68" zoom="14" preserve-drawing-buffer style="height: 300px; width: 600px">
       <ruter-route-line></ruter-route-line>
     </ruter-map>`,
    { maplibre: true }
  )
})

async function settle(page) {
  await page.evaluate(async () => {
    const el = document.querySelector("ruter-route-line")
    const map = await document.querySelector("ruter-map").whenReady()
    await el.updateComplete
    await new Promise((resolve) => requestAnimationFrame(resolve))
    map.triggerRepaint()
    await new Promise((resolve) => map.once("idle", resolve))
  })
}

// The colour drawn at the middle of each edge, as a print would see it
const colours = (page) =>
  page.evaluate(async (edges) => {
    const map = document.querySelector("ruter-map").map
    const canvas = map.getCanvas()
    const image = new Image()
    image.src = canvas.toDataURL()
    await image.decode()
    const copy = Object.assign(document.createElement("canvas"), { width: canvas.width, height: canvas.height })
    const ctx = copy.getContext("2d")
    ctx.drawImage(image, 0, 0)
    const scale = canvas.width / canvas.clientWidth
    return edges.map(([from, to]) => {
      const p = map.project([(from + to) / 2, 55.68])
      const [r, g, b] = ctx.getImageData(Math.round(p.x * scale), Math.round(p.y * scale), 1, 1).data
      return [r, g, b].map((v) => (v > 200 ? 1 : v < 55 ? 0 : "?")).join("")
    })
  }, EDGES)

test("each edge is drawn in its own colour", async ({ page }) => {
  await page.evaluate((data) => (document.querySelector("ruter-route-line").data = data), route(["#ff0000", "#0000ff", "#00ff00"]))
  await settle(page)
  expect(await colours(page)).toEqual(["100", "001", "010"])
})

test("recolouring updates the line, also when the same object is changed in place", async ({ page }) => {
  await page.evaluate((data) => (document.querySelector("ruter-route-line").data = data), route(["#ff0000", "#0000ff", "#00ff00"]))
  await settle(page)

  // A new object, as lab builds for each colour-by
  await page.evaluate((data) => (document.querySelector("ruter-route-line").data = data), route(["#00ff00", "#00ff00", "#ff0000"]))
  await settle(page)
  expect(await colours(page)).toEqual(["010", "010", "100"])

  // The same object, changed and handed back
  await page.evaluate(() => {
    const el = document.querySelector("ruter-route-line")
    const data = el.data
    data.features.forEach((f) => (f.properties.color = "#0000ff"))
    el.data = data
  })
  await settle(page)
  expect(await colours(page)).toEqual(["001", "001", "001"])
})

test("null clears the route", async ({ page }) => {
  await page.evaluate((data) => (document.querySelector("ruter-route-line").data = data), route(["#ff0000", "#ff0000", "#ff0000"]))
  await settle(page)
  expect(await colours(page)).toEqual(["100", "100", "100"])
  await page.evaluate(() => (document.querySelector("ruter-route-line").data = null))
  await settle(page)
  expect(await colours(page)).not.toContain("100")
})
