import { expect, test } from "@playwright/test"
import { mount, recordEvents } from "./helpers.js"

// <ruter-panel> in a <ruter-map>. basemap="none" keeps the map offline.

const panel = (attrs = "", title = "Vestkystruten") => `
  <ruter-panel ${attrs}>
    <div data-part="header">
      <h2 data-part="title">${title}</h2>
      <button type="button" data-part="close"><ruter-icon name="x"></ruter-icon></button>
    </div>
    <div data-part="content"><a href="#detaljer">Se rutedetaljer</a></div>
  </ruter-panel>
`

const inMap = (inner) => `
  <button id="opener">Open</button>
  <input id="search" placeholder="Search">
  <ruter-map basemap="none" center="10.4,56.1" zoom="8" style="width: 800px; height: 400px">${inner}</ruter-map>
`

// The map's padding, and the place on the map at a fixed point on screen
function view(page) {
  return page.evaluate(async () => {
    const map = await document.querySelector("ruter-map").whenReady()
    const { lng, lat } = map.unproject([400, 200])
    return { padding: map.getPadding(), lng: +lng.toFixed(6), lat: +lat.toFixed(6) }
  })
}

test.describe("behaviour", () => {
  test.beforeEach(async ({ page }) => {
    await mount(page, inMap(panel()), { maplibre: true })
  })

  test("starts closed and inert, as a dialog named by its title", async ({ page }) => {
    const el = page.locator("ruter-panel")
    await expect(el).toBeHidden()
    await expect(el).toHaveJSProperty("inert", true)
    await expect(el).toHaveAttribute("role", "dialog")

    await el.evaluate((el) => el.show())
    await expect(page.getByRole("dialog", { name: "Vestkystruten" })).toBeVisible()
    await expect(el).toHaveJSProperty("inert", false)
  })

  test("labels an empty close button by lang", async ({ page }) => {
    await expect(page.locator('[data-part="close"]')).toHaveAttribute("aria-label", "Luk")
  })

  test("show(), the close button and the open attribute fire ruter:panel-toggle", async ({ page }) => {
    const events = await recordEvents(page, "ruter:panel-toggle")
    const el = page.locator("ruter-panel")

    await el.evaluate((el) => el.show())
    await expect(el).toHaveAttribute("open", "")
    await page.getByRole("button", { name: "Luk" }).click()
    await expect(el).not.toHaveAttribute("open")
    await expect(el).toBeHidden()

    await el.evaluate((el) => el.setAttribute("open", ""))
    await el.evaluate((el) => el.toggle())
    await expect.poll(events).toEqual([{ open: true }, { open: false }, { open: true }, { open: false }])
  })

  test("Escape closes it and returns focus to where it was", async ({ page }) => {
    const el = page.locator("ruter-panel")
    await page.locator("#opener").focus()
    await el.evaluate((el) => el.show())
    await page.getByRole("link", { name: "Se rutedetaljer" }).focus()

    await page.keyboard.press("Escape")
    await expect(el).not.toHaveAttribute("open")
    await expect(page.locator("#opener")).toBeFocused()
  })

  test("Escape in a text field outside the panel leaves it open", async ({ page }) => {
    const el = page.locator("ruter-panel")
    await el.evaluate((el) => el.show())
    await page.locator("#search").focus()

    await page.keyboard.press("Escape")
    await expect(el).toHaveAttribute("open", "")
  })
})

test("a panel rendered open is shown without being toggled", async ({ page }) => {
  await mount(page, "", { maplibre: true })
  const events = await recordEvents(page, "ruter:panel-toggle")
  await page.evaluate((html) => (document.body.innerHTML = html), inMap(panel('open lang="en"', "Road segment")))
  await expect(page.getByRole("dialog", { name: "Road segment" })).toBeVisible()
  await expect(page.locator('[data-part="close"]')).toHaveAttribute("aria-label", "Close")
  expect(await events()).toEqual([])
})

test("Escape closes the most recently opened panel first", async ({ page }) => {
  await mount(page, inMap(panel('id="a"', "A") + panel('id="b" side="end"', "B")), { maplibre: true })
  await page.locator("#a").evaluate((el) => el.show())
  await page.locator("#b").evaluate((el) => el.show())

  await page.keyboard.press("Escape")
  await expect(page.locator("#b")).not.toHaveAttribute("open")
  await expect(page.locator("#a")).toHaveAttribute("open", "")
  await page.keyboard.press("Escape")
  await expect(page.locator("#a")).not.toHaveAttribute("open")
})

test("an open panel pads the map on its side without moving it", async ({ page }) => {
  await mount(page, inMap(panel('id="a"') + panel('id="b" side="end"')), { maplibre: true })
  const before = await view(page)
  expect(before.padding).toEqual({ top: 0, right: 0, bottom: 0, left: 0 })

  const edge = await page.locator("#a").evaluate((el) => {
    el.show()
    return el.offsetLeft + el.offsetWidth
  })
  await expect.poll(() => view(page)).toEqual({ ...before, padding: { top: 0, right: 0, bottom: 0, left: edge } })

  const right = await page.locator("#b").evaluate((el) => {
    el.show()
    return el.parentElement.clientWidth - el.offsetLeft
  })
  await expect.poll(async () => (await view(page)).padding).toEqual({ top: 0, right, bottom: 0, left: edge })

  await page.locator("#a").evaluate((el) => el.hide())
  await page.locator("#b").evaluate((el) => el.hide())
  await expect.poll(() => view(page)).toEqual(before)
})

test("on a phone, an open panel pads the bottom of the map", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 700 })
  await mount(page, panelPhone(), { maplibre: true })
  await page.evaluate(() => document.querySelector("ruter-map").whenReady())
  const top = await page.locator("ruter-panel").evaluate((el) => {
    el.show()
    return el.parentElement.clientHeight - el.offsetTop
  })
  expect(top).toBeGreaterThan(0)
  await expect.poll(async () => (await view(page)).padding).toEqual({ top: 0, right: 0, bottom: top, left: 0 })
})

const panelPhone = () =>
  `<ruter-map basemap="none" style="width: 375px; height: 400px">${panel()}</ruter-map>`

test("warns outside a map", async ({ page }) => {
  const warnings = []
  page.on("console", (message) => message.type() === "warning" && warnings.push(message.text()))
  await mount(page, panel())
  await expect.poll(() => warnings).toContain("<ruter-panel> must be placed inside <ruter-map>")
})
