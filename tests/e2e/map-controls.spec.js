import { expect, test } from "@playwright/test"
import { mount } from "./helpers.js"

// <ruter-map> draws <ruter-icon>s in MapLibre's control buttons. basemap="none" keeps the map offline.

const map = `<ruter-map basemap="none" controls="zoom geolocate fullscreen" style="height: 300px"></ruter-map>`

// { button class: icon name } for every control icon in the map
function controlIcons(page) {
  return page.evaluate(async () => {
    const el = document.querySelector("ruter-map")
    await el.whenReady()
    await new Promise((resolve) => setTimeout(resolve)) // let the observer run
    return [...el.querySelectorAll('[data-part="control-icon"]')].map((icon) => [
      icon.closest("button, summary").classList[0],
      icon.getAttribute("name")
    ])
  })
}

test("control buttons draw our icons instead of MapLibre's", async ({ page }) => {
  await mount(page, map, { maplibre: true })

  expect(await controlIcons(page)).toEqual([
    ["maplibregl-ctrl-zoom-in", "plus"],
    ["maplibregl-ctrl-zoom-out", "minus"],
    ["maplibregl-ctrl-geolocate", "locate"],
    ["maplibregl-ctrl-fullscreen", "maximize"],
    ["maplibregl-ctrl-attrib-button", "info"]
  ])
  const pictures = await page.evaluate(() =>
    [...document.querySelectorAll('[data-part="control-icon"]')].map((icon) => getComputedStyle(icon.parentElement).backgroundImage)
  )
  expect(new Set(pictures)).toEqual(new Set(["none"]))
  await expect(page.locator('[data-part="control-icon"] svg').first()).toBeVisible()
})

test("icons follow the button's state", async ({ page }) => {
  await mount(page, map, { maplibre: true })
  await controlIcons(page)

  // As MapLibre does on entering fullscreen and on a geolocation fix
  await page.evaluate(() => {
    const fullscreen = document.querySelector(".maplibregl-ctrl-fullscreen")
    fullscreen.classList.toggle("maplibregl-ctrl-shrink")
    fullscreen.classList.toggle("maplibregl-ctrl-fullscreen")
    document.querySelector(".maplibregl-ctrl-geolocate").classList.add("maplibregl-ctrl-geolocate-active")
  })
  await expect(page.locator('.maplibregl-ctrl-shrink [data-part="control-icon"]')).toHaveAttribute("name", "minimize")
  await expect(page.locator('.maplibregl-ctrl-geolocate [data-part="control-icon"]')).toHaveAttribute("name", "locate-fixed")
  await expect(page.locator('[data-part="control-icon"]')).toHaveCount(5)
})

test("controls the app adds get icons too", async ({ page }) => {
  await mount(page, `<ruter-map basemap="none" controls="" style="height: 300px"></ruter-map>`, { maplibre: true })
  await controlIcons(page)

  await page.evaluate(async () => {
    const el = document.querySelector("ruter-map")
    el.map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-left")
  })
  await expect(page.locator('.maplibregl-ctrl-zoom-in [data-part="control-icon"]')).toHaveAttribute("name", "plus")
})

test("the attribution starts shut, and the info button doesn't move as it toggles", async ({ page }) => {
  // A border-box reset, as most pages have, shrank MapLibre's collapsed box under the button
  await mount(page, `<style>* { box-sizing: border-box }</style>${map}`, { maplibre: true })
  await controlIcons(page)
  const attribution = page.locator(".maplibregl-ctrl-attrib")
  const button = page.locator(".maplibregl-ctrl-attrib-button")

  await expect(attribution).not.toHaveClass(/maplibregl-compact-show/)
  await expect(page.locator(".maplibregl-ctrl-attrib-inner")).toBeHidden()
  const shut = await button.boundingBox()

  await button.click()
  await expect(attribution).toHaveClass(/maplibregl-compact-show/)
  await expect(page.locator(".maplibregl-ctrl-attrib-inner")).toBeVisible()
  expect(await button.boundingBox()).toEqual(shut)
})
