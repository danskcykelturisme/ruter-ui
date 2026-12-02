import { expect, test } from "@playwright/test"
import { mount, recordEvents } from "./helpers.js"

// gestures="locked|cooperative" on <ruter-map>. basemap="none" keeps the map offline.

const HANDLERS = [
  "scrollZoom",
  "boxZoom",
  "dragRotate",
  "dragPan",
  "keyboard",
  "doubleClickZoom",
  "touchZoomRotate",
  "touchPitch"
]

const lockedMap = (attrs = "") =>
  `<ruter-map gestures="locked" basemap="none" style="height: 300px" ${attrs}></ruter-map>`
const plainMap = (attrs = "") => `<ruter-map basemap="none" style="height: 300px" ${attrs}></ruter-map>`

// The lock's markup, the cooperative handler and the state, for switching tests
function mode(page, selector = "ruter-map") {
  return page.evaluate(async (selector) => {
    const el = document.querySelector(selector)
    const map = await el.whenReady()
    return {
      state: el.dataset.state ?? null,
      button: el.querySelectorAll('[data-part="lock"]').length,
      scrim: el.querySelectorAll('[data-part="lock-scrim"]').length,
      cooperative: map.cooperativeGestures.isEnabled(),
      hint: el.querySelectorAll(".maplibregl-cooperative-gesture-screen").length
    }
  }, selector)
}

// Which of MapLibre's gesture handlers are on, once the map has loaded
function handlers(page, selector = "ruter-map") {
  return page.evaluate(
    async ({ selector, names }) => {
      const map = await document.querySelector(selector).whenReady()
      return Object.fromEntries(names.map((name) => [name, map[name].isEnabled()]))
    },
    { selector, names: HANDLERS }
  )
}

const all = (enabled) => Object.fromEntries(HANDLERS.map((name) => [name, enabled]))

test.beforeEach(async ({ page, baseURL }) => {
  await page.route((url) => !url.href.startsWith(baseURL), (route) => route.abort())
})

test("starts locked, with the map's gestures off", async ({ page }) => {
  await mount(page, lockedMap(), { maplibre: true })
  const map = page.locator("ruter-map")
  const button = map.locator('[data-part="lock"]')

  await expect(map).toHaveAttribute("data-state", "locked")
  await expect(button).toHaveAttribute("aria-pressed", "false")
  await expect(button).toHaveAccessibleName("Klik for at aktivere kortet")
  await expect(button.locator('ruter-icon[data-part="lock-icon"]')).toHaveAttribute("name", "lock")
  await expect(button.locator('[data-part="lock-icon"] > svg')).toBeVisible()
  await expect(map.locator('[data-part="lock-scrim"]')).toBeVisible()
  expect(await handlers(page)).toEqual(all(false))
  expect(await map.evaluate((el) => el.isLocked)).toBe(true)
})

test("the button unlocks and locks again, and fires ruter:map-lock-change", async ({ page }) => {
  await mount(page, lockedMap(), { maplibre: true })
  const events = await recordEvents(page, "ruter:map-lock-change")
  const map = page.locator("ruter-map")
  const button = map.locator('[data-part="lock"]')
  await handlers(page)

  await button.click()
  await expect(map).toHaveAttribute("data-state", "unlocked")
  await expect(button).toHaveAttribute("aria-pressed", "true")
  await expect(button).toHaveAttribute("data-pressed", "")
  await expect(button).toHaveAccessibleName("Kortet er aktivt")
  await expect(button.locator('[data-part="lock-icon"]')).toHaveAttribute("name", "lock-open")
  await expect(map.locator('[data-part="lock-scrim"]')).toBeHidden()
  expect(await handlers(page)).toEqual(all(true))

  // Keyboard: it's a real button
  await button.focus()
  await page.keyboard.press("Enter")
  await expect(map).toHaveAttribute("data-state", "locked")
  expect(await handlers(page)).toEqual(all(false))
  await expect(button).not.toHaveAttribute("data-pressed")

  expect(await events()).toEqual([
    { locked: false, reason: "trigger-press" },
    { locked: true, reason: "trigger-press" }
  ])
})

test("clicking the locked map unlocks it", async ({ page }) => {
  await mount(page, lockedMap(), { maplibre: true })
  const events = await recordEvents(page, "ruter:map-lock-change")
  const map = page.locator("ruter-map")
  await handlers(page)

  await map.click({ position: { x: 200, y: 200 } })
  await expect(map).toHaveAttribute("data-state", "unlocked")
  expect(await handlers(page)).toEqual(all(true))
  // A click on the map, outside the lock button
  expect(await events()).toEqual([{ locked: false, reason: "outside-press" }])
})

test("hovering the locked map hovers the lock button; not once unlocked", async ({ page }) => {
  await mount(page, lockedMap(), { maplibre: true })
  const map = page.locator("ruter-map")
  await handlers(page)
  // The icon's and label's colours, once the icon's transition has run
  const styles = () =>
    page.evaluate(async () => {
      const icon = document.querySelector('[data-part="lock-icon"]')
      await Promise.all(icon.getAnimations().map((a) => a.finished))
      return {
        icon: getComputedStyle(icon).borderColor,
        label: getComputedStyle(document.querySelector('[data-part="lock-label"]')).backgroundColor
      }
    })
  const rest = await styles()

  await page.locator('[data-part="lock"]').hover()
  const hovered = await styles()
  expect(hovered.icon).not.toBe(rest.icon)
  expect(hovered.label).not.toBe(rest.label)

  await map.hover({ position: { x: 200, y: 200 } })
  expect(await styles()).toEqual(hovered)

  await map.click({ position: { x: 200, y: 200 } })
  await map.hover({ position: { x: 220, y: 220 } })
  expect((await styles()).icon).toBe(rest.icon)
})

test("lock() and unlock()", async ({ page }) => {
  await mount(page, lockedMap(), { maplibre: true })
  const events = await recordEvents(page, "ruter:map-lock-change")
  const map = page.locator("ruter-map")
  await handlers(page)

  await map.evaluate((el) => el.unlock())
  await expect(map).toHaveAttribute("data-state", "unlocked")
  await map.evaluate((el) => el.unlock()) // already unlocked: no second event
  await map.evaluate((el) => el.lock())
  await expect(map).toHaveAttribute("data-state", "locked")
  expect(await events()).toEqual([
    { locked: false, reason: "imperative-action" },
    { locked: true, reason: "imperative-action" }
  ])
})

test("two maps on one page lock independently", async ({ page }) => {
  await mount(page, lockedMap('id="a"') + lockedMap('id="b"'), { maplibre: true })
  await handlers(page, "#a")
  await handlers(page, "#b")

  await page.locator('#a [data-part="lock"]').click()
  await expect(page.locator("#a")).toHaveAttribute("data-state", "unlocked")
  await expect(page.locator("#b")).toHaveAttribute("data-state", "locked")
  expect(await handlers(page, "#a")).toEqual(all(true))
  expect(await handlers(page, "#b")).toEqual(all(false))
  // No ids in the lock's markup, and the controls' own (the attribution's) are unique, so nothing clashes between maps
  await expect(page.locator('ruter-map [data-part^="lock"][id], ruter-map [data-part^="lock"] [id]')).toHaveCount(0)
  const ids = await page.locator("ruter-map [id]").evaluateAll((els) => els.map((el) => el.id))
  expect(ids.length).toBeGreaterThan(0)
  expect(new Set(ids).size).toBe(ids.length)
})

test("removing gestures turns the lock off; setting it again locks again", async ({ page }) => {
  await mount(page, lockedMap(), { maplibre: true })
  const map = page.locator("ruter-map")
  await handlers(page)
  await map.locator('[data-part="lock"]').click()

  await map.evaluate((el) => el.removeAttribute("gestures"))
  await expect(map.locator('[data-part="lock"]')).toHaveCount(0)
  await expect(map.locator('[data-part="lock-scrim"]')).toHaveCount(0)
  await expect(map).not.toHaveAttribute("data-state")
  expect(await handlers(page)).toEqual(all(true))
  expect(await map.evaluate((el) => el.isLocked)).toBe(false)

  await map.evaluate((el) => (el.gestures = "locked"))
  await expect(map).toHaveAttribute("gestures", "locked")
  await expect(map).toHaveAttribute("data-state", "locked")
  expect(await handlers(page)).toEqual(all(false))
})

test("a map without gestures is unchanged", async ({ page }) => {
  await mount(page, plainMap(), { maplibre: true })
  const map = page.locator("ruter-map")

  expect(await handlers(page)).toEqual(all(true))
  expect(await mode(page)).toEqual({ state: null, button: 0, scrim: 0, cooperative: false, hint: 0 })
  await expect(map.locator('[data-part="lock"]')).toHaveCount(0)
  await expect(map).not.toHaveAttribute("data-state")
  await map.evaluate((el) => el.unlock())
  await expect(map).not.toHaveAttribute("data-state")
})

test("unlocking leaves gestures the app turned off alone", async ({ page }) => {
  await mount(page, plainMap(), { maplibre: true })
  const map = page.locator("ruter-map")
  await handlers(page)

  await map.evaluate((el) => {
    el.map.dragRotate.disable()
    el.gestures = "locked"
  })
  await expect(map).toHaveAttribute("data-state", "locked")
  await map.locator('[data-part="lock"]').click()
  expect(await handlers(page)).toEqual({ ...all(true), dragRotate: false })
})

test("stays locked across a basemap style reload", async ({ page }) => {
  await mount(page, lockedMap(), { maplibre: true })
  const map = page.locator("ruter-map")
  await handlers(page)

  await map.evaluate(async (el) => {
    const reloaded = new Promise((resolve) => el.map.once("style.load", resolve))
    el.setAttribute("flavor", "dark")
    await reloaded
  })
  await expect(map).toHaveAttribute("data-state", "locked")
  await expect(map.locator('[data-part="lock"]')).toHaveCount(1)
  expect(await handlers(page)).toEqual(all(false))
})

test("labels follow lang and can be overridden", async ({ page }) => {
  await mount(
    page,
    `<div lang="en">${lockedMap('id="en"')}</div>` +
      lockedMap('id="custom" locked-text="Tryk for kort" unlocked-text="Aktivt"'),
    { maplibre: true }
  )
  await expect(page.locator('#en [data-part="lock-label"]')).toHaveText("Click to activate the map")
  await expect(page.locator('#custom [data-part="lock-label"]')).toHaveText("Tryk for kort")
  await page.locator('#custom [data-part="lock"]').click()
  await expect(page.locator('#custom [data-part="lock-label"]')).toHaveText("Aktivt")

  // Switching the language re-labels the button
  await page.locator("#en").evaluate((el) => el.parentElement.setAttribute("lang", "de"))
  await expect(page.locator('#en [data-part="lock-label"]')).toHaveText("Klicken, um die Karte zu aktivieren")
})

test("while locked, the wheel scrolls the page and pulses the button", async ({ page }) => {
  await mount(page, lockedMap() + `<div style="height: 3000px"></div>`, { maplibre: true })
  const map = page.locator("ruter-map")
  const button = map.locator('[data-part="lock"]')
  await handlers(page)
  const zoom = await map.evaluate((el) => el.map.getZoom())

  await page.mouse.move(200, 200)
  await page.mouse.wheel(0, 200)
  await expect(button).toHaveAttribute("data-pulse", "")
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
  expect(await map.evaluate((el) => el.map.getZoom())).toBe(zoom)
  // The pulse ends with the theme's animation
  await expect(button).not.toHaveAttribute("data-pulse", { timeout: 4000 })
})

test("while locked, touch on the map isn't blocked, so one finger scrolls the page", async ({ page }) => {
  await mount(page, lockedMap(), { maplibre: true })
  await handlers(page)

  // A non-passive listener calling preventDefault() would leave defaultPrevented set
  const prevented = await page.evaluate(() => {
    const scrim = document.querySelector('[data-part="lock-scrim"]')
    const touch = new Touch({ identifier: 1, target: scrim, clientX: 100, clientY: 100 })
    const event = new TouchEvent("touchstart", { touches: [touch], bubbles: true, cancelable: true })
    scrim.dispatchEvent(event)
    return event.defaultPrevented
  })
  expect(prevented).toBe(false)
  expect(await page.locator('[data-part="lock-scrim"]').evaluate((el) => getComputedStyle(el).touchAction)).toBe("auto")
})

test("cooperative: MapLibre's cooperative gestures, no lock", async ({ page }) => {
  await mount(page, plainMap('gestures="cooperative"'), { maplibre: true })
  const map = page.locator("ruter-map")
  const events = await recordEvents(page, "ruter:map-lock-change")

  expect(await mode(page)).toEqual({ state: null, button: 0, scrim: 0, cooperative: true, hint: 1 })
  expect(await handlers(page)).toEqual(all(true))
  expect(await map.evaluate((el) => el.isLocked)).toBe(false)
  await map.evaluate((el) => el.unlock()) // no lock here: a no-op
  expect(await events()).toEqual([])

  // The hint follows lang (the fixture is Danish)
  const hint = map.locator(".maplibregl-cooperative-gesture-screen .maplibregl-mobile-message")
  await expect(hint).toHaveText("Brug to fingre til at flytte kortet")
  await page.evaluate(() => document.documentElement.setAttribute("lang", "en"))
  await expect(hint).toHaveText("Use two fingers to move the map")
})

test("cooperative: a plain wheel scrolls the page, not the map", async ({ page }) => {
  await mount(page, plainMap('gestures="cooperative"') + `<div style="height: 3000px"></div>`, { maplibre: true })
  const map = page.locator("ruter-map")
  await handlers(page)
  const zoom = await map.evaluate((el) => el.map.getZoom())

  await page.mouse.move(200, 200)
  await page.mouse.wheel(0, 200)
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
  expect(await map.evaluate((el) => el.map.getZoom())).toBe(zoom)
})

test("switching gestures at runtime tears the previous mode down", async ({ page }) => {
  await mount(page, plainMap(), { maplibre: true })
  const map = page.locator("ruter-map")
  const set = (value) =>
    map.evaluate((el, value) => (value === null ? el.removeAttribute("gestures") : el.setAttribute("gestures", value)), value)
  const DEFAULT = { state: null, button: 0, scrim: 0, cooperative: false, hint: 0 }
  const LOCKED = { state: "locked", button: 1, scrim: 1, cooperative: false, hint: 0 }
  const COOPERATIVE = { state: null, button: 0, scrim: 0, cooperative: true, hint: 1 }
  await handlers(page)

  await set("locked")
  await expect(map).toHaveAttribute("data-state", "locked")
  expect(await mode(page)).toEqual(LOCKED)
  expect(await handlers(page)).toEqual(all(false))

  await set("cooperative")
  await expect(map.locator('[data-part="lock"]')).toHaveCount(0)
  expect(await mode(page)).toEqual(COOPERATIVE)
  expect(await handlers(page)).toEqual(all(true))

  await set("locked")
  await expect(map.locator('[data-part="lock"]')).toHaveCount(1)
  expect(await mode(page)).toEqual(LOCKED)
  expect(await handlers(page)).toEqual(all(false))

  // Unlocked, then cooperative, then locked again: it starts locked
  await map.locator('[data-part="lock"]').click()
  await set("cooperative")
  await set("locked")
  await expect(map).toHaveAttribute("data-state", "locked")
  expect(await handlers(page)).toEqual(all(false))

  await set(null)
  await expect(map.locator('[data-part="lock"]')).toHaveCount(0)
  expect(await mode(page)).toEqual(DEFAULT)
  expect(await handlers(page)).toEqual(all(true))

  await set("cooperative")
  expect(await mode(page)).toEqual(COOPERATIVE)
  await set(null)
  expect(await mode(page)).toEqual(DEFAULT)
})

test("an unknown gestures value warns and falls back to the default", async ({ page }) => {
  const warnings = []
  page.on("console", (message) => message.type() === "warning" && warnings.push(message.text()))
  await mount(page, plainMap('gestures="sometimes"'), { maplibre: true })

  expect(await mode(page)).toEqual({ state: null, button: 0, scrim: 0, cooperative: false, hint: 0 })
  expect(await handlers(page)).toEqual(all(true))
  expect(warnings.some((text) => text.includes('gestures="sometimes"'))).toBe(true)
})
