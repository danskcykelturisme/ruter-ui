import { expect, test } from "@playwright/test"
import { mount } from "./helpers.js"
import { encodeTile } from "./mvt.js"

// <ruter-taxonomy-layer>: hover, selection, the hit area and .filter. The
// tiles are three roads served from tests/e2e/mvt.js; basemap="none" keeps
// the map offline.

const SOURCE_LAYER = "public.roadtaxonomy_tiles"
const ROADS = [
  { id: 1, lat: 55.68, properties: { cykelvenlighed: 6, infrastruktur: 1, name: "Nice road" } },
  { id: 2, lat: 55.683, properties: { cykelvenlighed: 6, infrastruktur: 2, name: "Other road" } },
  { id: 3, lat: 55.677, properties: { cykelvenlighed: 2, infrastruktur: 1, name: "Unsafe road" } }
].map((road) => ({ ...road, coordinates: [[12.555, road.lat], [12.585, road.lat]] }))

const layer = (attrs = "", zoom = 14) => `
  <ruter-map basemap="none" controls="" center="12.57,55.68" zoom="${zoom}" style="height: 400px; width: 600px">
    <ruter-taxonomy-layer tiles="/test-tiles/{z}/{x}/{y}.pbf" ${attrs}></ruter-taxonomy-layer>
  </ruter-map>`

test.beforeEach(async ({ page, baseURL }) => {
  await page.route((url) => !url.href.startsWith(baseURL), (route) => route.abort())
  await page.route("**/test-tiles/**", (route) => {
    const [z, x, y] = new URL(route.request().url()).pathname.match(/(\d+)\/(\d+)\/(\d+)\.pbf$/).slice(1).map(Number)
    route.fulfill({ contentType: "application/x-protobuf", body: encodeTile(SOURCE_LAYER, ROADS, z, x, y) })
  })
})

// Waits until the map has drawn everything it has asked for.
async function settle(page) {
  await page.evaluate(async () => {
    const map = await document.querySelector("ruter-map").whenReady()
    await new Promise((resolve) => requestAnimationFrame(resolve))
    map.triggerRepaint()
    await new Promise((resolve) => map.once("idle", resolve))
  })
}

async function open(page, attrs, zoom) {
  await mount(page, layer(attrs, zoom), { maplibre: true })
  await settle(page)
  // Records ruter:feature-select and ruter:feature-click, without the feature object itself
  await page.evaluate(() => {
    window.__select = []
    window.__click = []
    document.addEventListener("ruter:feature-select", ({ detail }) =>
      window.__select.push({
        id: detail.id,
        name: detail.properties?.name ?? null,
        byClick: !!detail.feature && !!detail.lngLat,
        reason: detail.reason
      })
    )
    document.addEventListener("ruter:feature-click", ({ detail }) => window.__click.push(detail.properties.name))
  })
}

// Page coordinates of a point on a road
async function onRoad(page, id) {
  const road = ROADS.find((r) => r.id === id)
  return page.evaluate((lat) => {
    const map = document.querySelector("ruter-map").map
    const rect = map.getCanvas().getBoundingClientRect()
    const p = map.project([12.57, lat])
    return { x: rect.left + p.x, y: rect.top + p.y }
  }, road.lat)
}

async function hover(page, id) {
  const { x, y } = await onRoad(page, id)
  await page.mouse.move(x, y)
}

async function click(page, id) {
  const { x, y } = await onRoad(page, id)
  await page.mouse.click(x, y)
}

const state = (page, id) =>
  page.evaluate(
    ({ id, sourceLayer }) => {
      const el = document.querySelector("ruter-taxonomy-layer")
      return el.map.getFeatureState({ source: el.sourceId, sourceLayer, id })
    },
    { id, sourceLayer: SOURCE_LAYER }
  )

// A new flavor reloads the basemap style (an empty one, with basemap="none")
async function reloadStyle(page) {
  await page.evaluate(() => {
    const el = document.querySelector("ruter-map")
    const loaded = new Promise((resolve) => el.map.once("style.load", resolve))
    el.setAttribute("flavor", el.getAttribute("flavor") === "dark" ? "light" : "dark")
    return loaded
  })
  await settle(page)
}

const cursor = (page) => page.evaluate(() => document.querySelector("ruter-map").map.getCanvas().style.cursor)

// Road ids drawn by one of the layer's layers (line, glow, highlight, hit)
const drawn = (page, part = "line") =>
  page.evaluate((part) => {
    const el = document.querySelector("ruter-taxonomy-layer")
    const features = el.map.queryRenderedFeatures({ layers: [`${el.uid}-${part}`] })
    return [...new Set(features.map((f) => f.id))].sort()
  }, part)

test.describe("interactive", () => {
  test("hovering a road highlights it with a pointer cursor; leaving clears it", async ({ page }) => {
    await open(page, "interactive")
    await hover(page, 1)
    await expect.poll(() => state(page, 1)).toMatchObject({ hover: true })
    expect(await cursor(page)).toBe("pointer")

    await hover(page, 2)
    await expect.poll(() => state(page, 2)).toMatchObject({ hover: true })
    expect(await state(page, 1)).toMatchObject({ hover: false })

    await page.mouse.move(300, 20) // off every road
    await expect.poll(() => state(page, 2)).toMatchObject({ hover: false })
    expect(await cursor(page)).toBe("")
  })

  test("clicking a road selects it, reflects selected and fires ruter:feature-select", async ({ page }) => {
    await open(page, "interactive")
    const roads = page.locator("ruter-taxonomy-layer")

    await click(page, 1)
    await expect(roads).toHaveAttribute("selected", "1")
    expect(await state(page, 1)).toMatchObject({ selected: true })

    await click(page, 2)
    await expect(roads).toHaveAttribute("selected", "2")
    expect(await state(page, 1)).toMatchObject({ selected: false })
    expect(await state(page, 2)).toMatchObject({ selected: true })

    // Clicking the selected road again changes nothing, so it selects nothing
    await click(page, 2)
    await expect.poll(() => page.evaluate(() => window.__click.length)).toBe(3)

    expect(await page.evaluate(() => window.__select)).toEqual([
      { id: 1, name: "Nice road", byClick: true, reason: "feature-press" },
      { id: 2, name: "Other road", byClick: true, reason: "feature-press" }
    ])
    expect(await page.evaluate(() => window.__click)).toEqual(["Nice road", "Other road", "Other road"])
  })

  test("below interactive-min-zoom a road takes no hover, cursor or click", async ({ page }) => {
    await open(page, "interactive", 9)
    await hover(page, 1)
    await click(page, 1)
    await page.waitForTimeout(100)
    expect(await state(page, 1)).toEqual({})
    expect(await cursor(page)).toBe("")
    expect(await page.evaluate(() => window.__select)).toEqual([])
    expect(await page.evaluate(() => window.__click)).toEqual([])

    // interactive-min-zoom lowers the threshold
    await page.evaluate(() => document.querySelector("ruter-taxonomy-layer").setAttribute("interactive-min-zoom", "8"))
    await settle(page)
    await click(page, 1)
    // At this zoom the three roads are a few pixels apart: any of them will do
    await expect(page.locator("ruter-taxonomy-layer")).toHaveAttribute("selected", /^[123]$/)
  })

  test("inert takes no pointer input and keeps the app's cursor", async ({ page }) => {
    await open(page, "interactive inert")
    await page.evaluate(() => (document.querySelector("ruter-map").map.getCanvas().style.cursor = "crosshair"))
    await hover(page, 1)
    await click(page, 1)
    await page.waitForTimeout(100)
    expect(await state(page, 1)).toEqual({})
    expect(await cursor(page)).toBe("crosshair")
    expect(await page.evaluate(() => window.__click)).toEqual([])

    // Without inert: pointer over a road, the app's cursor back after it
    await page.evaluate(() => document.querySelector("ruter-taxonomy-layer").removeAttribute("inert"))
    await page.mouse.move(300, 20)
    await hover(page, 1)
    await expect.poll(() => cursor(page)).toBe("pointer")
    await page.mouse.move(300, 20)
    await expect.poll(() => cursor(page)).toBe("crosshair")
  })

  test("without interactive, a click fires ruter:feature-click (wide hit area) but selects nothing", async ({ page }) => {
    await open(page, "")
    const { x, y } = await onRoad(page, 1)
    await page.mouse.move(x, y + 6) // off the thin line, inside the 16px hit area
    await expect.poll(() => cursor(page)).toBe("pointer")
    await page.mouse.click(x, y + 6)
    await expect.poll(() => page.evaluate(() => window.__click)).toEqual(["Nice road"])
    expect(await state(page, 1)).toEqual({})
    await expect(page.locator("ruter-taxonomy-layer")).not.toHaveAttribute("selected", /.*/)
  })
})

test.describe("selection from code", () => {
  test("the selected attribute highlights a road from the start, without an event", async ({ page }) => {
    await open(page, 'selected="3"')
    expect(await state(page, 3)).toMatchObject({ selected: true })
    expect(await page.evaluate(() => document.querySelector("ruter-taxonomy-layer").selected)).toBe(3)
    expect(await page.evaluate(() => window.__select)).toEqual([])
  })

  test(".select(id) and .clearSelection() move the highlight and fire ruter:feature-select", async ({ page }) => {
    await open(page, "")
    const roads = page.locator("ruter-taxonomy-layer")

    await roads.evaluate((el) => el.select(2))
    await expect(roads).toHaveAttribute("selected", "2")
    expect(await state(page, 2)).toMatchObject({ selected: true })

    await roads.evaluate((el) => el.clearSelection())
    await expect(roads).not.toHaveAttribute("selected", /.*/)
    expect(await state(page, 2)).toMatchObject({ selected: false })

    expect(await page.evaluate(() => window.__select)).toEqual([
      { id: 2, name: null, byClick: false, reason: "imperative-action" },
      { id: null, name: null, byClick: false, reason: "imperative-action" }
    ])
  })

  test("writing selected fires ruter:feature-select with reason none", async ({ page }) => {
    await open(page, "")
    const roads = page.locator("ruter-taxonomy-layer")

    await roads.evaluate((el) => el.setAttribute("selected", "1"))
    await expect.poll(() => state(page, 1)).toMatchObject({ selected: true })
    await roads.evaluate((el) => (el.selected = 3))
    await expect(roads).toHaveAttribute("selected", "3")
    // .select() of the selected road changes nothing and fires nothing
    await roads.evaluate((el) => el.select(3))
    await roads.evaluate((el) => el.removeAttribute("selected"))

    await expect.poll(() => page.evaluate(() => window.__select)).toEqual([
      { id: 1, name: null, byClick: false, reason: "none" },
      { id: 3, name: null, byClick: false, reason: "none" },
      { id: null, name: null, byClick: false, reason: "none" }
    ])
  })

  test("the selection survives a style reload", async ({ page }) => {
    await open(page, 'selected="1"')
    await reloadStyle(page)
    await settle(page)
    expect(await state(page, 1)).toMatchObject({ selected: true })
    expect(await drawn(page, "highlight")).toEqual([1, 2, 3])
  })
})

test.describe(".filter", () => {
  test("is ANDed with hide and applied to the line, highlight and hit area", async ({ page }) => {
    await open(page, "interactive")
    expect(await drawn(page)).toEqual([1, 2, 3])

    await page.evaluate(() => {
      document.querySelector("ruter-taxonomy-layer").filter = ["in", ["get", "infrastruktur"], ["literal", [1]]]
    })
    await settle(page)
    for (const part of ["line", "glow", "highlight", "hit"]) expect(await drawn(page, part)).toEqual([1, 3])

    await page.evaluate(() => document.querySelector("ruter-taxonomy-layer").setAttribute("hide", "unsafe"))
    await settle(page)
    for (const part of ["line", "hit"]) expect(await drawn(page, part)).toEqual([1])

    // A filtered-out road takes no hover
    await hover(page, 2)
    await page.waitForTimeout(100)
    expect(await state(page, 2)).toEqual({})
  })

  test("an array changed in place and handed back applies again", async ({ page }) => {
    await open(page, "")
    await page.evaluate(() => {
      const roads = document.querySelector("ruter-taxonomy-layer")
      window.__filter = ["in", ["get", "infrastruktur"], ["literal", [2]]]
      roads.filter = window.__filter
    })
    await settle(page)
    expect(await drawn(page)).toEqual([2])

    await page.evaluate(() => {
      window.__filter[2][1] = [1]
      document.querySelector("ruter-taxonomy-layer").filter = window.__filter
    })
    await settle(page)
    expect(await drawn(page)).toEqual([1, 3])
  })

  test("is kept across style reloads, and null clears it", async ({ page }) => {
    await open(page, "")
    await page.evaluate(() => {
      document.querySelector("ruter-taxonomy-layer").filter = ["==", ["get", "infrastruktur"], 2]
    })
    await settle(page)
    expect(await drawn(page)).toEqual([2])

    await reloadStyle(page)
    await settle(page)
    expect(await drawn(page)).toEqual([2])

    await page.evaluate(() => (document.querySelector("ruter-taxonomy-layer").filter = null))
    await settle(page)
    expect(await drawn(page)).toEqual([1, 2, 3])
  })
})

test("the highlight reads its colours and widths from the theme", async ({ page }) => {
  await mount(page, layer('style="--ruter-map-highlight: rgb(255 0 0); --ruter-map-highlight-width: 7"'), { maplibre: true })
  await settle(page)
  const paint = await page.evaluate(() => {
    const el = document.querySelector("ruter-taxonomy-layer")
    const get = (part, prop) => el.map.getPaintProperty(`${el.uid}-${part}`, prop)
    return {
      color: get("highlight", "line-color"),
      width: get("highlight", "line-width"),
      glow: get("glow", "line-color"),
      glowWidth: get("glow", "line-width")
    }
  })
  expect(paint).toEqual({ color: "rgba(255, 0, 0, 1)", width: 7, glow: "rgba(147, 197, 253, 0.502)", glowWidth: 12 })
})
