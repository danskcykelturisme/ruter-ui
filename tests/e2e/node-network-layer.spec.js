import { expect, test } from "@playwright/test"
import { mount, recordEvents } from "./helpers.js"

// <ruter-node-network-layer> with a small network near Copenhagen: four
// nodes (two share the number 12, as numbers repeat in real networks) and
// three routes, one of them proposed and one one-way.

const node = (id, ref, lng, lat, state = "active") => ({
  type: "Feature",
  geometry: { type: "Point", coordinates: [lng, lat] },
  properties: { kind: "node", id, ref, state }
})
const route = (id, from, to, coordinates, extra = {}) => ({
  type: "Feature",
  geometry: { type: "LineString", coordinates },
  properties: { kind: "route", id, from, to, ref: "", length_m: 1000, state: "active", oneway: false, ...extra }
})

const A = [12.55, 55.68]
const B = [12.57, 55.68]
const C = [12.59, 55.68]
const D = [12.57, 55.69]
const NETWORK = {
  type: "FeatureCollection",
  meta: { format_version: 1 },
  features: [
    route(901, 1001, 1002, [A, B], { ref: "12-34" }),
    route(902, 1002, 1003, [B, C], { ref: "34-103", state: "proposed" }),
    route(903, 1002, 1004, [B, D], { ref: "12-34", oneway: true }),
    node(1001, "12", ...A),
    node(1002, "34", ...B),
    node(1003, "103", ...C, "proposed"),
    node(1004, "12", ...D)
  ]
}

async function setup(page, baseURL, { attrs = "", zoom = 13, after = "" } = {}) {
  await page.route((url) => !url.href.startsWith(baseURL), (route) => route.abort())
  await mount(
    page,
    `<ruter-map basemap="none" controls="" center="12.57,55.684" zoom="${zoom}" preserve-drawing-buffer style="height: 400px; width: 800px">
       <ruter-node-network-layer ${attrs}></ruter-node-network-layer>
       ${after}
     </ruter-map>`,
    { maplibre: true }
  )
  await page.evaluate((data) => (document.querySelector("ruter-node-network-layer").data = data), NETWORK)
  await settle(page)
}

async function settle(page) {
  await page.evaluate(async () => {
    const el = document.querySelector("ruter-node-network-layer")
    const map = await document.querySelector("ruter-map").whenReady()
    await el.updateComplete
    await new Promise((resolve) => setTimeout(resolve, 50))
    map.triggerRepaint()
    await new Promise((resolve) => map.once("idle", resolve))
  })
}

// Rendered features in the layer's own layers, by role
const rendered = (page) =>
  page.evaluate(() => {
    const el = document.querySelector("ruter-node-network-layer")
    const map = el.map
    const [routes, nodes, selected] = el.layerIds()
    const ids = (layer) =>
      [...new Set(map.queryRenderedFeatures({ layers: [layer] }).map((f) => f.properties.id))].sort((a, b) => a - b)
    return { routes: ids(routes), nodes: ids(nodes), selected: ids(selected) }
  })

// Where a node is on screen, in page coordinates
const screenPoint = (page, lngLat) =>
  page.evaluate((lngLat) => {
    const map = document.querySelector("ruter-map").map
    const rect = map.getCanvas().getBoundingClientRect()
    const p = map.project(lngLat)
    return { x: rect.left + p.x, y: rect.top + p.y }
  }, lngLat)

test("at a town's zoom: the routes, proposed ones too, and every node", async ({ page, baseURL }) => {
  await setup(page, baseURL)
  expect(await rendered(page)).toEqual({ routes: [901, 902, 903], nodes: [1001, 1002, 1003, 1004], selected: [] })
})

test("zoomed out: only the lines", async ({ page, baseURL }) => {
  await setup(page, baseURL, { zoom: 10 })
  expect(await rendered(page)).toEqual({ routes: [901, 902, 903], nodes: [], selected: [] })
})

test("node-min-zoom moves the threshold", async ({ page, baseURL }) => {
  await setup(page, baseURL, { zoom: 10, attrs: 'node-min-zoom="9"' })
  expect((await rendered(page)).nodes).toEqual([1001, 1002, 1003, 1004])
})

test("selected nodes are drawn apart, at every zoom, in the accent", async ({ page, baseURL }) => {
  await setup(page, baseURL, { attrs: 'selected="1001 1004"' })
  expect(await rendered(page)).toMatchObject({ nodes: [1002, 1003], selected: [1001, 1004] })
  expect(await page.evaluate(() => document.querySelector("ruter-node-network-layer").selectedIds)).toEqual([1001, 1004])

  // The ring of a selected node is the strong accent; an unselected one is white
  const ring = (lngLat) =>
    page.evaluate(async (lngLat) => {
      const map = document.querySelector("ruter-map").map
      const canvas = map.getCanvas()
      const image = new Image()
      image.src = canvas.toDataURL()
      await image.decode()
      const copy = Object.assign(document.createElement("canvas"), { width: canvas.width, height: canvas.height })
      const ctx = copy.getContext("2d")
      ctx.drawImage(image, 0, 0)
      const scale = canvas.width / canvas.clientWidth
      const p = map.project(lngLat)
      // Inside the circle, left of the number
      return [...ctx.getImageData(Math.round((p.x - 8) * scale), Math.round(p.y * scale), 1, 1).data.slice(0, 3)]
    }, lngLat)
  expect(await ring(A)).toEqual([23, 114, 75]) // --ruter-accent-strong #17724b
  expect(await ring(B)).toEqual([255, 255, 255])

  // Zoomed out, the selection stays and the others go
  await page.evaluate(() => document.querySelector("ruter-map").map.jumpTo({ zoom: 9 }))
  await settle(page)
  expect(await rendered(page)).toMatchObject({ nodes: [], selected: [1001, 1004] })

  // A new selection redraws
  await page.evaluate(() => document.querySelector("ruter-node-network-layer").setAttribute("selected", "1002"))
  await settle(page)
  expect(await rendered(page)).toMatchObject({ nodes: [], selected: [1002] })
})

test("a click on a node fires ruter:feature-click with its OSM id and number", async ({ page, baseURL }) => {
  await setup(page, baseURL)
  const events = await recordEvents(page, "ruter:feature-click")
  const p = await screenPoint(page, D)
  await page.mouse.click(p.x + 2, p.y + 1)
  const [event] = await events()
  expect(event).toMatchObject({ kind: "node", id: 1004, ref: "12" })
  expect(event.lngLat).toMatchObject({ lng: D[0], lat: D[1] })

  // Away from every node: nothing
  await page.mouse.click(p.x, p.y + 60)
  expect(await events()).toHaveLength(1)
})

test("a mouse needs to hit the node; the pointer shows over one", async ({ page, baseURL }) => {
  await setup(page, baseURL)
  const events = await recordEvents(page, "ruter:feature-click")
  const p = await screenPoint(page, C)
  await page.mouse.click(p.x + 30, p.y)
  expect(await events()).toEqual([])

  await page.mouse.move(p.x, p.y)
  await expect.poll(() => page.evaluate(() => document.querySelector("ruter-map").map.getCanvas().style.cursor)).toBe("pointer")
  await page.mouse.move(p.x, p.y + 80)
  await expect.poll(() => page.evaluate(() => document.querySelector("ruter-map").map.getCanvas().style.cursor)).not.toBe("pointer")
})

test("inert: no events and no pointer", async ({ page, baseURL }) => {
  await setup(page, baseURL, { attrs: "inert" })
  const events = await recordEvents(page, "ruter:feature-click")
  const p = await screenPoint(page, B)
  await page.mouse.move(p.x, p.y)
  await page.mouse.click(p.x, p.y)
  expect(await events()).toEqual([])
  expect(await page.evaluate(() => document.querySelector("ruter-map").map.getCanvas().style.cursor)).not.toBe("pointer")
})

test("nodesInView() and ruter:nodes-in-view-change list what a rider can click", async ({ page, baseURL }) => {
  await setup(page, baseURL)
  const refs = () =>
    page.evaluate(() =>
      document
        .querySelector("ruter-node-network-layer")
        .nodesInView()
        .map((f) => `${f.properties.ref}:${f.properties.id}`)
    )
  expect(await refs()).toEqual(["12:1001", "12:1004", "34:1002", "103:1003"])

  const events = await recordEvents(page, "ruter:nodes-in-view-change")
  // Pan so only the east end is in view
  await page.evaluate(() => document.querySelector("ruter-map").map.jumpTo({ center: [12.62, 55.68] }))
  await expect.poll(async () => (await events()).length).toBe(1)
  expect(await refs()).toEqual(["103:1003"])

  // Zoomed out, nothing is clickable
  await page.evaluate(() => document.querySelector("ruter-map").map.jumpTo({ zoom: 9 }))
  await expect.poll(async () => (await events()).length).toBe(2)
  expect(await refs()).toEqual([])
})

test("the nodes stay above an overlay placed after the layer", async ({ page, baseURL }) => {
  await setup(page, baseURL, { after: "<ruter-route-line></ruter-route-line>" })
  const order = await page.evaluate(() => {
    const map = document.querySelector("ruter-map").map
    const layer = document.querySelector("ruter-node-network-layer")
    const line = document.querySelector("ruter-route-line")
    const ids = map.getStyle().layers.map((l) => l.id)
    return {
      network: layer.layerIds().map((id) => ids.indexOf(id)),
      route: line.layerIds().map((id) => ids.indexOf(id))
    }
  })
  const [routes, nodes, selected] = order.network
  expect(routes).toBeLessThan(Math.min(...order.route))
  expect(nodes).toBeGreaterThan(Math.max(...order.route))
  expect(selected).toBeGreaterThan(nodes)
})

test.describe("on a touch screen", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 400, height: 700 } })

  test("a tap within 22px of a node picks it (a 44 × 44 px target)", async ({ page, baseURL }) => {
    await setup(page, baseURL)
    const events = await recordEvents(page, "ruter:feature-click")
    const p = await screenPoint(page, C)
    await page.touchscreen.tap(p.x + 19, p.y - 19)
    await expect.poll(async () => (await events()).length).toBe(1)
    expect((await events())[0]).toMatchObject({ kind: "node", id: 1003, ref: "103" })
  })
})
