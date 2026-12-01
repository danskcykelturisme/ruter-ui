import { expect, test } from "@playwright/test"
import { mount, recordEvents } from "./helpers.js"

// <ruter-map>'s controls are our own elements, never MapLibre's. basemap="none"
// keeps the map offline; tests that need a real style use carto with its tiles
// blocked.

const MAP_STYLE = 'style="height: 400px; width: 600px"'

async function ready(page, selector = "ruter-map") {
  await page.evaluate(async (selector) => {
    const el = document.querySelector(selector)
    await el.whenReady()
    await new Promise((resolve) => requestAnimationFrame(resolve)) // let Lit render
  }, selector)
}

function blockNetwork(page, baseURL) {
  return page.route((url) => !url.href.startsWith(baseURL), (route) => route.abort())
}

const buttonLabels = (page, scope = "ruter-map") =>
  page.locator(`${scope} [data-part="button"]`).evaluateAll((buttons) => buttons.map((b) => b.getAttribute("aria-label")))

test.describe("placement", () => {
  test("the default draws zoom in and out as one group, and the attribution", async ({ page }) => {
    await mount(page, `<ruter-map basemap="none" ${MAP_STYLE}></ruter-map>`, { maplibre: true })
    await ready(page)

    await expect(page.locator('ruter-map-controls[position="top-right"][data-generated] > ruter-button-group[orientation="vertical"] > *')).toHaveCount(2)
    await expect(page.locator("ruter-map-zoom-in")).toHaveCount(1)
    await expect(page.locator("ruter-map-zoom-out")).toHaveCount(1)
    await expect(page.locator('ruter-map-controls[position="bottom-right"][data-generated] > ruter-map-attribution')).toHaveCount(1)
    expect(await buttonLabels(page)).toEqual(["Zoom ind", "Zoom ud", "Kortets kilder"])
    // Nothing of MapLibre's
    await expect(page.locator(".maplibregl-ctrl")).toHaveCount(0)
  })

  test("controls lists the ones the map draws; scale goes bottom-left", async ({ page }) => {
    await mount(
      page,
      `<ruter-map basemap="none" controls="zoom compass geolocate fullscreen globe scale" ${MAP_STYLE}></ruter-map>`,
      { maplibre: true }
    )
    await ready(page)

    const topRight = page.locator('ruter-map-controls[position="top-right"] > *')
    expect(await topRight.evaluateAll((els) => els.map((el) => el.localName))).toEqual([
      "ruter-button-group",
      "ruter-map-compass",
      "ruter-map-geolocate",
      "ruter-map-fullscreen",
      "ruter-map-globe"
    ])
    await expect(page.locator('ruter-map-controls[position="bottom-left"] > ruter-map-scale')).toHaveCount(1)
  })

  test('controls="" leaves just the attribution, and unknown names warn', async ({ page }) => {
    const warnings = []
    page.on("console", (msg) => msg.type() === "warning" && warnings.push(msg.text()))
    await mount(page, `<ruter-map basemap="none" controls="" ${MAP_STYLE}></ruter-map>`, { maplibre: true })
    await ready(page)
    expect(await buttonLabels(page)).toEqual(["Kortets kilder"])

    await page.evaluate(() => document.querySelector("ruter-map").setAttribute("controls", "zoom wobble"))
    await expect(page.locator("ruter-map-zoom-in")).toHaveCount(1)
    expect(warnings.some((w) => w.includes('unknown control "wobble"'))).toBe(true)
  })

  test("an area of the app's own replaces the shorthand, even when added later", async ({ page }) => {
    await mount(page, `<ruter-map basemap="none" controls="zoom fullscreen" ${MAP_STYLE}></ruter-map>`, { maplibre: true })
    await ready(page)
    await expect(page.locator("ruter-map-fullscreen")).toHaveCount(1)

    await page.evaluate(() => {
      document.querySelector("ruter-map").insertAdjacentHTML(
        "beforeend",
        '<ruter-map-controls position="top-left"><ruter-map-compass></ruter-map-compass></ruter-map-controls>'
      )
    })
    await expect(page.locator("ruter-map-controls[data-generated] ruter-map-fullscreen")).toHaveCount(0)
    await expect(page.locator('ruter-map-controls[position="top-left"] ruter-map-compass [data-part="button"]')).toBeEnabled()
    // The attribution stays, since the app placed none
    await expect(page.locator("ruter-map-attribution")).toHaveCount(1)

    // Removing it brings the shorthand back
    await page.evaluate(() => document.querySelector('ruter-map-controls[position="top-left"]').remove())
    await expect(page.locator("ruter-map-controls[data-generated] ruter-map-fullscreen")).toHaveCount(1)
  })

  test("an attribution of the app's own replaces the map's", async ({ page }) => {
    await mount(
      page,
      `<ruter-map basemap="none" ${MAP_STYLE}>
        <ruter-map-controls position="bottom-left"><ruter-map-attribution open></ruter-map-attribution></ruter-map-controls>
      </ruter-map>`,
      { maplibre: true }
    )
    await ready(page)
    await expect(page.locator("ruter-map-attribution")).toHaveCount(1)
    await expect(page.locator('ruter-map-controls[position="bottom-left"] [data-part="text"]')).toBeVisible()
  })

  test("areas sit in their corners, inside the map", async ({ page }) => {
    await mount(
      page,
      `<ruter-map basemap="none" ${MAP_STYLE}>
        <ruter-map-controls position="top-left"><ruter-map-zoom-in></ruter-map-zoom-in></ruter-map-controls>
        <ruter-map-controls position="top-right"><ruter-map-zoom-out></ruter-map-zoom-out></ruter-map-controls>
        <ruter-map-controls position="bottom-left"><ruter-map-compass></ruter-map-compass></ruter-map-controls>
      </ruter-map>`,
      { maplibre: true }
    )
    await ready(page)
    const map = await page.locator("ruter-map").boundingBox()
    const box = (sel) => page.locator(sel).boundingBox()
    const inset = 12
    const topLeft = await box('ruter-map-controls[position="top-left"] > *')
    const topRight = await box('ruter-map-controls[position="top-right"] > *')
    const bottomLeft = await box('ruter-map-controls[position="bottom-left"] > *')
    const bottomRight = await box("ruter-map-attribution")
    expect([topLeft.x - map.x, topLeft.y - map.y]).toEqual([inset, inset])
    expect([map.x + map.width - (topRight.x + topRight.width), topRight.y - map.y]).toEqual([inset, inset])
    expect([bottomLeft.x - map.x, map.y + map.height - (bottomLeft.y + bottomLeft.height)]).toEqual([inset, inset])
    expect(map.x + map.width - (bottomRight.x + bottomRight.width)).toBe(inset)
  })

  test("controls are outline buttons at the map's size", async ({ page }) => {
    await mount(page, `<ruter-map basemap="none" controls="zoom compass" ${MAP_STYLE}></ruter-map>`, { maplibre: true })
    await ready(page)
    await expect(page.locator('ruter-map-compass > ruter-button[variant="outline"][square] > button[data-part="button"]')).toHaveCount(1)

    const box = () =>
      page.locator('ruter-map-compass [data-part="button"]').evaluate((b) => [b.offsetWidth, b.offsetHeight])
    expect(await box()).toEqual([36, 36])
    for (const [size, px] of [["sm", 28], ["lg", 44]]) {
      await page.locator("ruter-map").evaluate((map, size) => map.setAttribute("size", size), size)
      expect(await box()).toEqual([px, px])
    }
  })

  test("a control outside a map warns and stays disabled", async ({ page }) => {
    const warnings = []
    page.on("console", (msg) => msg.type() === "warning" && warnings.push(msg.text()))
    await mount(page, `<ruter-map-zoom-in></ruter-map-zoom-in>`, { maplibre: true })
    await expect(page.locator('ruter-map-zoom-in [data-part="button"]')).toBeDisabled()
    expect(warnings).toContain("<ruter-map-zoom-in> must be placed inside <ruter-map>")
  })
})

test.describe("controls", () => {
  test("zoom in and out, disabled at the map's limits", async ({ page }) => {
    await mount(page, `<ruter-map basemap="none" zoom="5" ${MAP_STYLE}></ruter-map>`, { maplibre: true })
    await ready(page)
    const zoom = () => page.evaluate(() => document.querySelector("ruter-map").map.getZoom())

    await page.locator('ruter-map-zoom-in [data-part="button"]').click()
    await expect.poll(zoom).toBe(6)
    await page.locator('ruter-map-zoom-out [data-part="button"]').click()
    await expect.poll(zoom).toBe(5)

    await page.evaluate(() => document.querySelector("ruter-map").map.setMinZoom(4))
    await page.locator('ruter-map-zoom-out [data-part="button"]').click()
    await expect.poll(zoom).toBe(4)
    await expect(page.locator('ruter-map-zoom-out [data-part="button"]')).toBeDisabled()
    await page.evaluate(() => document.querySelector("ruter-map").map.setMaxZoom(5))
    await page.locator('ruter-map-zoom-in [data-part="button"]').click()
    await expect.poll(zoom).toBe(5)
    await expect(page.locator('ruter-map-zoom-in [data-part="button"]')).toBeDisabled()
  })

  test("the compass turns with the map and turns it back to north", async ({ page }) => {
    await mount(page, `<ruter-map basemap="none" controls="compass" ${MAP_STYLE}></ruter-map>`, { maplibre: true })
    await ready(page)
    const compass = page.locator("ruter-map-compass")
    await expect(compass).toHaveAttribute("data-state", "north")

    await page.evaluate(() => document.querySelector("ruter-map").map.setBearing(45))
    await expect(compass).toHaveAttribute("data-state", "rotated")
    await expect(compass.locator('[data-part="icon"]')).toHaveAttribute("style", "rotate: -45deg")

    await compass.locator('[data-part="button"]').click()
    await expect.poll(() => page.evaluate(() => document.querySelector("ruter-map").map.getBearing())).toBe(0)
    await expect(compass).toHaveAttribute("data-state", "north")
  })

  test("the attribution starts shut and lists the basemap's credits, then the map's", async ({ page, baseURL }) => {
    await blockNetwork(page, baseURL)
    await mount(page, `<ruter-map basemap="carto" ${MAP_STYLE}></ruter-map>`, { maplibre: true })
    await ready(page)
    const attribution = page.locator("ruter-map-attribution")
    const button = attribution.locator('[data-part="button"]')
    const text = attribution.locator('[data-part="text"]')

    await expect(attribution).toHaveAttribute("data-state", "closed")
    await expect(button).toHaveAttribute("aria-expanded", "false")
    await expect(text).toBeHidden()

    await button.click()
    await expect(attribution).toHaveAttribute("data-state", "open")
    await expect(button).toHaveAttribute("aria-expanded", "true")
    await expect(text).toBeVisible()
    await expect(text).toContainText("OpenStreetMap")
    await expect(text).toContainText("CARTO")
    await expect(text).toContainText("Dansk Cykelturisme")
    expect(await button.getAttribute("aria-controls")).toBe(await text.getAttribute("id"))

    await page.evaluate(() => document.querySelector("ruter-map").setAttribute("attribution", "© Lab"))
    await expect(text).toContainText("© Lab")
    await expect(text).not.toContainText("Dansk Cykelturisme")
  })

  test("the scale draws a round distance no longer than max-width", async ({ page }) => {
    await mount(
      page,
      `<ruter-map basemap="none" center="12.5,55.7" zoom="12" ${MAP_STYLE}>
        <ruter-map-controls position="bottom-left">
          <ruter-map-scale></ruter-map-scale>
          <ruter-map-scale unit="imperial" max-width="150"></ruter-map-scale>
        </ruter-map-controls>
      </ruter-map>`,
      { maplibre: true }
    )
    await ready(page)
    const [metric, imperial] = await page.locator("ruter-map-scale").evaluateAll((scales) =>
      scales.map((s) => ({
        label: s.querySelector('[data-part="label"]').textContent.trim(),
        width: s.querySelector('[data-part="bar"]').getBoundingClientRect().width
      }))
    )
    // About 1078 m across 100px at zoom 12 and this latitude: rounded down to 1 km
    expect(metric.label).toBe("1 km")
    expect(metric.width).toBeGreaterThan(0)
    expect(metric.width).toBeLessThanOrEqual(100)
    expect(imperial.label).toMatch(/ ft$|mi$/)
    expect(imperial.width).toBeLessThanOrEqual(150)

    // Follows the zoom
    await page.evaluate(() => document.querySelector("ruter-map").map.setZoom(16))
    await expect(page.locator('ruter-map-scale:first-child [data-part="label"]')).toHaveText("50 m")
  })

  test("fullscreen puts the map in full screen and back", async ({ page }) => {
    await mount(page, `<ruter-map basemap="none" controls="fullscreen" ${MAP_STYLE}></ruter-map>`, { maplibre: true })
    await ready(page)
    const events = await recordEvents(page, "ruter:map-fullscreen-change")
    const map = page.locator("ruter-map")
    const button = page.locator('ruter-map-fullscreen [data-part="button"]')

    await button.click()
    await expect(map).toHaveAttribute("data-fullscreen", "native")
    expect(await page.evaluate(() => document.fullscreenElement?.localName)).toBe("ruter-map")
    await expect(button).toHaveAttribute("aria-label", "Afslut fuld skærm")
    await expect(button.locator('[data-part="icon"]')).toHaveAttribute("name", "minimize")

    await button.click()
    await expect(map).not.toHaveAttribute("data-fullscreen")
    await expect(button.locator('[data-part="icon"]')).toHaveAttribute("name", "maximize")
    expect(await events()).toEqual([{ fullscreen: true }, { fullscreen: false }])
  })

  test("without element full screen, the map covers the window; Escape leaves", async ({ page }) => {
    await mount(page, `<ruter-map basemap="none" controls="fullscreen" ${MAP_STYLE}></ruter-map>`, { maplibre: true })
    await ready(page)
    await page.evaluate(() => {
      Element.prototype.requestFullscreen = () => Promise.reject(new TypeError("not supported"))
    })
    const map = page.locator("ruter-map")

    await page.locator('ruter-map-fullscreen [data-part="button"]').click()
    await expect(map).toHaveAttribute("data-fullscreen", "pseudo")
    await expect(page.locator("ruter-map-fullscreen")).toHaveAttribute("data-state", "on")
    const viewport = page.viewportSize()
    const box = await map.boundingBox()
    expect([box.x, box.y, box.width, box.height]).toEqual([0, 0, viewport.width, viewport.height])

    await page.keyboard.press("Escape")
    await expect(map).not.toHaveAttribute("data-fullscreen")
    await expect(page.locator("ruter-map-fullscreen")).toHaveAttribute("data-state", "off")
  })

  test("terrain is disabled without elevation data, and toggles with it", async ({ page, baseURL }) => {
    await blockNetwork(page, baseURL)
    await mount(
      page,
      `<ruter-map basemap="none" ${MAP_STYLE}>
        <ruter-map-controls>
          <ruter-map-terrain id="none"></ruter-map-terrain>
          <ruter-map-terrain id="dem" tiles="https://dem.example/{z}/{x}/{y}.png" encoding="terrarium" exaggeration="2"></ruter-map-terrain>
        </ruter-map-controls>
      </ruter-map>`,
      { maplibre: true }
    )
    await ready(page)
    const terrain = () => page.evaluate(() => document.querySelector("ruter-map").map.getTerrain())
    await expect(page.locator('#none [data-part="button"]')).toBeDisabled()
    await expect(page.locator("#none")).toHaveAttribute("data-state", "unavailable")

    const button = page.locator('#dem [data-part="button"]')
    await button.click()
    await expect(button).toHaveAttribute("aria-pressed", "true")
    expect(await terrain()).toEqual({ source: "ruter-terrain", exaggeration: 2 })

    // A new basemap drops the terrain; the control puts it back
    await page.evaluate(() => document.querySelector("ruter-map").setAttribute("basemap", "carto"))
    await expect.poll(() => page.evaluate(() => !!document.querySelector("ruter-map").map.getSource("carto"))).toBe(true)
    await expect.poll(terrain).toEqual({ source: "ruter-terrain", exaggeration: 2 })

    await button.click()
    await expect(button).toHaveAttribute("aria-pressed", "false")
    expect(await terrain()).toBeNull()
  })

  test("the globe switches the projection and keeps it across basemaps", async ({ page, baseURL }) => {
    await blockNetwork(page, baseURL)
    await mount(page, `<ruter-map basemap="none" controls="globe" ${MAP_STYLE}></ruter-map>`, { maplibre: true })
    await ready(page)
    const projection = () => page.evaluate(() => document.querySelector("ruter-map").map.getProjection()?.type ?? "mercator")
    const button = page.locator('ruter-map-globe [data-part="button"]')

    await button.click()
    await expect(button).toHaveAttribute("aria-pressed", "true")
    expect(await projection()).toBe("globe")

    await page.evaluate(() => document.querySelector("ruter-map").setAttribute("basemap", "carto"))
    await expect.poll(() => page.evaluate(() => !!document.querySelector("ruter-map").map.getSource("carto"))).toBe(true)
    await expect.poll(projection).toBe("globe")

    await button.click()
    expect(await projection()).toBe("mercator")
    await expect(page.locator("ruter-map-globe")).toHaveAttribute("data-state", "off")
  })

  test("an app's own button: label, state and click", async ({ page }) => {
    await mount(
      page,
      `<ruter-map basemap="none" ${MAP_STYLE}>
        <ruter-map-controls>
          <ruter-map-button id="filters" icon="funnel" label="Filtre" expanded="false" panel="filter-panel"></ruter-map-button>
          <ruter-map-button id="pois" icon="map-pin" label="Seværdigheder" pressed="true"></ruter-map-button>
        </ruter-map-controls>
      </ruter-map>`,
      { maplibre: true }
    )
    await ready(page)
    const filters = page.locator('#filters [data-part="button"]')
    await expect(filters).toHaveAttribute("aria-label", "Filtre")
    await expect(filters).toHaveAttribute("aria-expanded", "false")
    await expect(filters).toHaveAttribute("aria-controls", "filter-panel")
    await expect(filters).not.toHaveAttribute("aria-pressed")
    await expect(filters.locator('[data-part="icon"]')).toHaveAttribute("name", "funnel")
    await expect(page.locator('#pois [data-part="button"]')).toHaveAttribute("aria-pressed", "true")

    await page.evaluate(() => {
      const el = document.getElementById("filters")
      el.addEventListener("click", () => el.setAttribute("expanded", "true"))
    })
    await filters.click()
    await expect(filters).toHaveAttribute("aria-expanded", "true")
  })

  test("an app's outline buttons in a corner area look like the controls", async ({ page }) => {
    await mount(
      page,
      `<ruter-map basemap="none" ${MAP_STYLE}>
        <ruter-map-controls>
          <ruter-map-button id="control" icon="layers" label="Lag" expanded="false"></ruter-map-button>
          <ruter-dropdown-menu id="menu">
            <ruter-button variant="outline" square><button type="button" data-part="trigger" aria-label="Lag">L</button></ruter-button>
            <div data-part="content"><button type="button" data-part="item">Kort</button></div>
          </ruter-dropdown-menu>
          <ruter-button id="own" variant="outline" square><button type="button" aria-label="Egen" aria-pressed="false">E</button></ruter-button>
          <ruter-button-group id="group" orientation="vertical">
            <ruter-button variant="outline" square><button type="button" aria-label="a">a</button></ruter-button>
            <ruter-button variant="outline" square><button type="button" aria-label="b">b</button></ruter-button>
          </ruter-button-group>
        </ruter-map-controls>
      </ruter-map>`,
      { maplibre: true }
    )
    await ready(page)
    const props = ["background-color", "background-image", "color", "border-top-color", "box-shadow"]
    const look = (selector) =>
      page.locator(selector).evaluate((el, props) => {
        const cs = getComputedStyle(el)
        return Object.fromEntries(props.map((p) => [p, cs.getPropertyValue(p)]))
      }, props)
    const control = '#control [data-part="button"]'
    const trigger = '#menu [data-part="trigger"]'
    const own = "#own > button"

    expect(await look(trigger)).toEqual(await look(control))
    expect(await look(own)).toEqual(await look(control))
    // A group casts one shadow, as the zoom buttons do
    expect((await look("#group > ruter-button:first-child > button"))["box-shadow"]).toBe("none")
    expect(await page.locator("#group").evaluate((el) => getComputedStyle(el).boxShadow)).toBe((await look(control))["box-shadow"])

    // On: an open menu, a pressed toggle. Without transitions, so the control is read at its end state
    await page.addStyleTag({ content: "* { transition: none !important }" })
    await page.locator(control).evaluate((b) => b.setAttribute("aria-expanded", "true"))
    await page.locator(trigger).click()
    await page.locator(own).evaluate((b) => b.setAttribute("aria-pressed", "true"))
    await page.mouse.move(0, 0)
    await expect(page.locator("#menu")).toHaveAttribute("data-state", "open")
    expect(await look(trigger)).toEqual(await look(control))
    expect(await look(own)).toEqual(await look(control))
  })

  test("labels follow lang, and label overrides them", async ({ page }) => {
    await mount(
      page,
      `<ruter-map basemap="none" lang="en" controls="zoom compass fullscreen" ${MAP_STYLE}></ruter-map>`,
      { maplibre: true }
    )
    await ready(page)
    expect(await buttonLabels(page)).toEqual(["Zoom in", "Zoom out", "Reset bearing to north", "Enter fullscreen", "Map attribution"])

    await page.evaluate(() => document.querySelector("ruter-map").setAttribute("lang", "de"))
    await expect(page.locator('ruter-map-zoom-in [data-part="button"]')).toHaveAttribute("aria-label", "Vergrößern")

    await page.evaluate(() => document.querySelector("ruter-map-zoom-in").setAttribute("label", "Nærmere"))
    await expect(page.locator('ruter-map-zoom-in [data-part="button"]')).toHaveAttribute("aria-label", "Nærmere")
  })

  test("controls let go of a removed map, and work in a new one", async ({ page }) => {
    const errors = []
    page.on("pageerror", (error) => errors.push(error.message))
    await mount(page, `<ruter-map basemap="none" ${MAP_STYLE}></ruter-map>`, { maplibre: true })
    await ready(page)
    await page.evaluate(async () => {
      const el = document.querySelector("ruter-map")
      el.remove()
      await new Promise((resolve) => setTimeout(resolve))
      document.body.append(el)
    })
    await expect.poll(() => page.evaluate(() => !!document.querySelector("ruter-map").map)).toBe(true)
    await expect(page.locator('ruter-map-zoom-in [data-part="button"]')).toBeEnabled()
    await page.locator('ruter-map-zoom-in [data-part="button"]').click()
    await expect.poll(() => page.evaluate(() => document.querySelector("ruter-map").map.getZoom())).toBe(7.5)
    expect(errors).toEqual([])
  })
})

test.describe("geolocate", () => {
  test.use({ geolocation: { longitude: 12.57, latitude: 55.68, accuracy: 50 }, permissions: ["geolocation"] })

  test("finds the position, follows it until the map is moved, and turns off", async ({ page, context }) => {
    await mount(page, `<ruter-map basemap="none" controls="geolocate" zoom="8" ${MAP_STYLE}></ruter-map>`, {
      maplibre: true
    })
    await ready(page)
    const events = await recordEvents(page, "ruter:geolocate")
    const control = page.locator("ruter-map-geolocate")
    const button = control.locator('[data-part="button"]')
    const camera = () =>
      page.evaluate(() => {
        const map = document.querySelector("ruter-map").map
        const { lng, lat } = map.getCenter()
        return { lng: +lng.toFixed(2), lat: +lat.toFixed(2), zoom: Math.round(map.getZoom()) }
      })

    const look = () =>
      button.evaluate((el) => {
        const style = getComputedStyle(el)
        return { color: style.color, border: style.borderTopColor, tint: style.backgroundImage }
      })

    await expect(control).toHaveAttribute("data-state", "off")
    const off = await look()
    await button.click()
    await expect(control).toHaveAttribute("data-state", "active")
    await expect(button).toHaveAttribute("aria-pressed", "true")
    await expect.poll(async () => (await look()).border).not.toBe(off.border)
    await expect(button.locator('[data-part="icon"]')).toHaveAttribute("name", "locate-fixed")
    await expect.poll(camera).toEqual({ lng: 12.57, lat: 55.68, zoom: 15 })
    await expect(page.locator('ruter-map [data-part="user-location"]')).toHaveCount(1)
    const circle = await page.locator('ruter-map [data-part="accuracy"]').boundingBox()
    expect(circle.width).toBeGreaterThan(10)
    expect((await events())[0]).toMatchObject({ longitude: 12.57, latitude: 55.68, accuracy: 50 })

    // Moving the map stops the following, but keeps the position
    await page.evaluate(() => document.querySelector("ruter-map").map.panBy([200, 0], { duration: 0 }))
    await expect(control).toHaveAttribute("data-state", "background")
    await expect(page.locator('ruter-map [data-part="user-location"]')).toHaveCount(1)
    // Still pressed, but without the accent: the off look, its tint cleared
    await expect(button).toHaveAttribute("aria-pressed", "true")
    await expect
      .poll(look)
      .toEqual({ color: off.color, border: off.border, tint: "linear-gradient(rgba(0, 0, 0, 0), rgba(0, 0, 0, 0))" })

    // A new position moves the dot, not the map
    await context.setGeolocation({ longitude: 12.6, latitude: 55.7 })
    await expect.poll(async () => (await events()).length).toBeGreaterThan(1)
    expect((await camera()).lng).not.toBe(12.6)

    // A click follows again, another turns it off
    await button.click()
    await expect(control).toHaveAttribute("data-state", "active")
    await expect.poll(camera).toMatchObject({ lng: 12.6, lat: 55.7 })
    await button.click()
    await expect(control).toHaveAttribute("data-state", "off")
    await expect(page.locator('ruter-map [data-part="user-location"], ruter-map [data-part="accuracy"]')).toHaveCount(0)
  })
})

test.describe("geolocate, denied", () => {
  test.use({ permissions: [] })

  test("is unavailable once the user denies it", async ({ page }) => {
    await mount(page, `<ruter-map basemap="none" controls="geolocate" ${MAP_STYLE}></ruter-map>`, { maplibre: true })
    await ready(page)
    const errors = await recordEvents(page, "ruter:geolocate-error")
    const control = page.locator("ruter-map-geolocate")
    // Headless Chromium denies an unpermitted request; the permissions API may already say so
    if ((await control.getAttribute("data-state")) !== "unavailable") {
      await control.locator('[data-part="button"]').click()
    }
    await expect(control).toHaveAttribute("data-state", "unavailable")
    await expect(control.locator('[data-part="button"]')).toBeDisabled()
    await expect(control.locator('[data-part="icon"]')).toHaveAttribute("name", "locate-off")
    expect((await errors()).every((e) => e.code === 1)).toBe(true)
  })
})
