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

test("each panel takes its own --ruter-panel-width, and the map pads to it", async ({ page }) => {
  await mount(
    page,
    inMap(panel('id="a" style="--ruter-panel-width: 200px" open') + panel('id="b" side="end" style="--ruter-panel-width: 40%" open')),
    { maplibre: true }
  )
  const widths = () => page.locator("ruter-panel").evaluateAll((els) => els.map((el) => el.offsetWidth))
  expect(await widths()).toEqual([200, 320]) // 40% of the 800px map
  await expect.poll(async () => (await view(page)).padding).toEqual({ top: 0, right: 332, bottom: 0, left: 212 }) // plus the 12px inset

  // Changing the width of an open panel re-pads the map
  await page.locator("#a").evaluate((el) => el.style.setProperty("--ruter-panel-width", "300px"))
  expect(await widths()).toEqual([300, 320])
  await expect.poll(async () => (await view(page)).padding).toEqual({ top: 0, right: 332, bottom: 0, left: 312 })

  // A width wider than the map is capped, leaving the inset on both sides
  await page.locator("#b").evaluate((el) => el.style.setProperty("--ruter-panel-width", "2000px"))
  expect(await widths()).toEqual([300, 776])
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

test.describe("open-change", () => {
  test.beforeEach(async ({ page }) => {
    await mount(page, inMap(panel()), { maplibre: true })
  })

  test("fires before every change the user or a method asks for, with its reason", async ({ page }) => {
    const changes = await recordEvents(page, "ruter:open-change")
    const toggles = await recordEvents(page, "ruter:panel-toggle")
    const el = page.locator("ruter-panel")

    await el.evaluate((el) => el.show())
    await page.getByRole("button", { name: "Luk" }).click()
    await el.evaluate((el) => el.toggle())
    await page.getByRole("link", { name: "Se rutedetaljer" }).focus()
    await page.keyboard.press("Escape")
    await expect(el).not.toHaveAttribute("open")
    // hide() while closed changes nothing
    await el.evaluate((el) => el.hide())

    // The app's own change to `open` is not asked for, so it isn't announced
    await el.evaluate((el) => el.setAttribute("open", ""))
    await el.evaluate((el) => (el.open = false))

    expect(await changes()).toEqual([
      { open: true, reason: "imperative-action" },
      { open: false, reason: "close-press" },
      { open: true, reason: "imperative-action" },
      { open: false, reason: "escape-key" }
    ])
    // ruter:panel-toggle still fires on every change
    expect(await toggles()).toHaveLength(6)
  })

  test("preventDefault() leaves it as it is", async ({ page }) => {
    const toggles = await recordEvents(page, "ruter:panel-toggle")
    const el = page.locator("ruter-panel")
    await page.evaluate(() => {
      document.addEventListener("ruter:open-change", (e) => {
        if (e.detail.reason !== "imperative-action") e.preventDefault()
      })
    })
    await el.evaluate((el) => el.show())
    await page.getByRole("button", { name: "Luk" }).click()
    await page.getByRole("link", { name: "Se rutedetaljer" }).focus()
    await page.keyboard.press("Escape")
    await expect(el).toHaveAttribute("open", "")
    expect(await toggles()).toEqual([{ open: true }])

    await page.evaluate(() => document.addEventListener("ruter:open-change", (e) => e.preventDefault()))
    await el.evaluate((el) => el.hide())
    await expect(el).toHaveAttribute("open", "")
  })
})

test.describe("state attributes and animation", () => {
  test.beforeEach(async ({ page }) => {
    await mount(page, inMap(panel()), { maplibre: true })
  })

  test("data-open and data-closed follow the state from the start", async ({ page }) => {
    const el = page.locator("ruter-panel")
    await expect(el).toHaveAttribute("data-closed", "")
    await expect(el).not.toHaveAttribute("data-open")
    await el.evaluate((el) => el.show())
    await expect(el).toHaveAttribute("data-open", "")
    await expect(el).not.toHaveAttribute("data-closed")
    await el.evaluate((el) => el.hide())
    await expect(el).toHaveAttribute("data-closed", "")
    await expect(el).not.toHaveAttribute("data-open")
  })

  test("opens from data-starting-style and completes when its transition ends", async ({ page }) => {
    const el = page.locator("ruter-panel")
    const opened = await el.evaluate(async (el) => {
      el.show()
      const starting = el.hasAttribute("data-starting-style")
      await new Promise((resolve) => el.addEventListener("ruter:open-change-complete", resolve, { once: true }))
      return { starting, after: el.hasAttribute("data-starting-style"), running: el.getAnimations().length }
    })
    expect(opened).toEqual({ starting: true, after: false, running: 0 })
  })

  test("closing keeps it shown and usable with data-ending-style until its transition ends", async ({ page }) => {
    const el = page.locator("ruter-panel")
    const complete = await recordEvents(page, "ruter:open-change-complete")
    await el.evaluate((el) => el.show())
    await expect.poll(complete).toEqual([{ open: true }])

    const closing = await el.evaluate(async (el) => {
      el.hide()
      const during = {
        ending: el.hasAttribute("data-ending-style"),
        closed: el.hasAttribute("data-closed"),
        inert: el.inert,
        visibility: getComputedStyle(el).visibility,
        running: el.getAnimations().length > 0
      }
      await new Promise((resolve) => el.addEventListener("ruter:open-change-complete", resolve, { once: true }))
      const after = {
        ending: el.hasAttribute("data-ending-style"),
        inert: el.inert,
        visibility: getComputedStyle(el).visibility,
        running: el.getAnimations().length > 0
      }
      return { during, after }
    })
    expect(closing.during).toEqual({ ending: true, closed: true, inert: false, visibility: "visible", running: true })
    expect(closing.after).toEqual({ ending: false, inert: true, visibility: "hidden", running: false })
    expect(await complete()).toEqual([{ open: true }, { open: false }])
  })

  test("opening again mid-close cancels the close", async ({ page }) => {
    const el = page.locator("ruter-panel")
    const complete = await recordEvents(page, "ruter:open-change-complete")
    await el.evaluate((el) => el.show())
    await expect.poll(complete).toEqual([{ open: true }])

    await el.evaluate((el) => {
      el.hide()
      el.show()
    })
    await expect(el).not.toHaveAttribute("data-ending-style")
    await expect.poll(complete).toEqual([{ open: true }, { open: true }])
    await expect(el).toBeVisible()
    await expect(el).toHaveJSProperty("inert", false)
  })

  test("with reduced motion it fades out where it is, without sliding", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    const el = page.locator("ruter-panel")
    await el.evaluate((el) => el.show())
    await expect(el).toHaveJSProperty("inert", false)
    const state = await el.evaluate((el) => {
      el.hide()
      const cs = getComputedStyle(el)
      return { ending: el.hasAttribute("data-ending-style"), translate: cs.translate, fading: el.getAnimations().some((a) => a.transitionProperty === "opacity") }
    })
    expect(state).toEqual({ ending: true, translate: "none", fading: true })
    await expect(el).toHaveJSProperty("inert", true)
    await expect(el).not.toHaveAttribute("data-ending-style")
  })
})

test.describe("focus and description", () => {
  const form = `
    <ruter-panel>
      <div data-part="header">
        <h2 data-part="title">Rapportér</h2>
        <button type="button" data-part="close"><ruter-icon name="x"></ruter-icon></button>
      </div>
      <div data-part="content">
        <p data-part="description">Fortæl os om vejen.</p>
        <textarea autofocus aria-label="Bemærkning"></textarea>
      </div>
    </ruter-panel>
  `

  test("opening focuses its [autofocus] element, and closing returns focus", async ({ page }) => {
    await mount(page, inMap(form), { maplibre: true })
    await page.locator("#opener").focus()
    await page.locator("ruter-panel").evaluate((el) => el.show())
    await expect(page.getByRole("textbox", { name: "Bemærkning" })).toBeFocused()

    await page.locator("ruter-panel").evaluate((el) => el.hide())
    await expect(page.locator("#opener")).toBeFocused()
  })

  test("without [autofocus], opening leaves focus where it is", async ({ page }) => {
    await mount(page, inMap(panel()), { maplibre: true })
    await page.locator("#opener").focus()
    await page.locator("ruter-panel").evaluate((el) => el.show())
    await expect(page.locator("#opener")).toBeFocused()
  })

  test("the description part describes the dialog", async ({ page }) => {
    await mount(page, inMap(form), { maplibre: true })
    const el = page.locator("ruter-panel")
    const id = await page.locator('[data-part="description"]').getAttribute("id")
    expect(id).toBeTruthy()
    await expect(el).toHaveAttribute("aria-describedby", id)
    await el.evaluate((el) => el.show())
    await expect(page.getByRole("dialog", { name: "Rapportér" })).toHaveAccessibleDescription("Fortæl os om vejen.")
  })
})

test.describe("swipe to close", () => {
  const sheet = `
    <ruter-map basemap="none" style="width: 375px; height: 400px">
      <ruter-panel open>
        <div data-part="header">
          <h2 data-part="title">Vestkystruten</h2>
          <button type="button" data-part="close"><ruter-icon name="x"></ruter-icon></button>
        </div>
        <div data-part="content"><div style="height: 600px">Lang tekst</div></div>
      </ruter-panel>
    </ruter-map>
  `

  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 700 })
    await mount(page, sheet, { maplibre: true })
  })

  // Presses on `from` (the title) and drags down by dy in steps (a frame
  // apart), then waits `pause` ms. Returns a function that lets go.
  async function drag(page, dy, { pause = 0, steps = 8, from = page.locator('[data-part="title"]') } = {}) {
    const box = await from.boundingBox()
    const x = box.x + Math.min(box.width / 2, 20)
    const y = box.y + box.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x, y + dy, { steps })
    if (pause) await page.waitForTimeout(pause)
    return () => page.mouse.up()
  }

  test("the header is the drag handle, so the content still scrolls", async ({ page }) => {
    await expect(page.locator('[data-part="header"]')).toHaveCSS("touch-action", "none")
    await expect(page.locator('[data-part="content"]')).toHaveCSS("touch-action", "auto")
  })

  test("the sheet follows the drag, and springs back from a short one", async ({ page }) => {
    const changes = await recordEvents(page, "ruter:open-change")
    const el = page.locator("ruter-panel")
    const release = await drag(page, 30, { pause: 200 })
    await expect(el).toHaveAttribute("data-swiping", "")
    expect(await el.evaluate((el) => el.style.getPropertyValue("--ruter-panel-swipe-y"))).toBe("30px")
    expect(await el.evaluate((el) => getComputedStyle(el).translate)).toBe("0px 30px")

    await release()
    await expect(el).not.toHaveAttribute("data-swiping")
    await expect(el).toHaveAttribute("open", "")
    await expect.poll(() => el.evaluate((el) => getComputedStyle(el).translate)).toBe("none")
    expect(await changes()).toEqual([])
  })

  test("let go still, past half its height, it closes with reason swipe", async ({ page }) => {
    const changes = await recordEvents(page, "ruter:open-change")
    const el = page.locator("ruter-panel")
    const height = await el.evaluate((el) => el.offsetHeight)
    const release = await drag(page, Math.ceil(height * 0.5) + 10, { pause: 200 })
    await release()
    await expect(el).not.toHaveAttribute("open")
    await expect(el).not.toHaveAttribute("data-swiping")
    await expect(el).toBeHidden()
    expect(await changes()).toEqual([{ open: false, reason: "swipe" }])
  })

  test("a flick closes it; the same drag held still before letting go doesn't", async ({ page }) => {
    const el = page.locator("ruter-panel")
    const height = await el.evaluate((el) => el.offsetHeight)
    expect(height * 0.5).toBeGreaterThan(60)

    // Dragged, then held still before letting go
    let release = await drag(page, 60, { pause: 200 })
    await release()
    await expect(el).not.toHaveAttribute("data-swiping")
    await expect(el).toHaveAttribute("open", "")
    await expect.poll(() => el.evaluate((el) => getComputedStyle(el).translate)).toBe("none")

    // Let go while moving fast: dispatched in the page, so the timing holds on a busy machine
    await page.locator('[data-part="title"]').evaluate(async (title) => {
      const { left, top } = title.getBoundingClientRect()
      const at = (type, dy) =>
        title.dispatchEvent(
          new PointerEvent(type, { bubbles: true, pointerId: 7, isPrimary: true, clientX: left + 10, clientY: top + 10 + dy })
        )
      const frame = () => new Promise((resolve) => setTimeout(resolve, 10))
      at("pointerdown", 0)
      await frame()
      at("pointermove", 30)
      await frame()
      at("pointermove", 60)
      await frame()
      at("pointerup", 60)
    })
    await expect(el).not.toHaveAttribute("open")
  })

  test("springs out at the speed it's let go, on a Web Animation the close waits for", async ({ page }) => {
    const el = page.locator("ruter-panel")
    const closing = await page.locator('[data-part="title"]').evaluate(async (title) => {
      const panel = title.closest("ruter-panel")
      const { left, top } = title.getBoundingClientRect()
      const at = (type, dy) =>
        title.dispatchEvent(
          new PointerEvent(type, { bubbles: true, pointerId: 7, isPrimary: true, clientX: left + 10, clientY: top + 10 + dy })
        )
      const frame = () => new Promise((resolve) => setTimeout(resolve, 10))
      at("pointerdown", 0)
      await frame()
      at("pointermove", 30)
      await frame()
      at("pointermove", 60)
      await frame()
      at("pointerup", 60)
      const [spring] = panel.getAnimations().filter((a) => !(a instanceof CSSTransition))
      return {
        spring: !!spring,
        ending: panel.hasAttribute("data-ending-style"),
        swiping: panel.hasAttribute("data-swiping"),
        target: panel.style.getPropertyValue("--ruter-panel-swipe-y") === `${panel.offsetHeight}px`
      }
    })
    expect(closing).toEqual({ spring: true, ending: true, swiping: true, target: true })
    await expect(el).not.toHaveAttribute("data-ending-style")
    await expect(el).not.toHaveAttribute("data-swiping")
    await expect(el).toBeHidden()
  })

  test("dragged past half and thrown back up, it stays open", async ({ page }) => {
    const el = page.locator("ruter-panel")
    await page.locator('[data-part="title"]').evaluate(async (title) => {
      const panel = title.closest("ruter-panel")
      const { left, top } = title.getBoundingClientRect()
      const down = panel.offsetHeight * 0.7
      const at = (type, dy) =>
        title.dispatchEvent(
          new PointerEvent(type, { bubbles: true, pointerId: 7, isPrimary: true, clientX: left + 10, clientY: top + 10 + dy })
        )
      const frame = () => new Promise((resolve) => setTimeout(resolve, 10))
      at("pointerdown", 0)
      await frame()
      at("pointermove", down)
      await new Promise((resolve) => setTimeout(resolve, 150))
      at("pointermove", down - 30)
      await frame()
      at("pointermove", down - 60)
      await frame()
      at("pointerup", down - 60)
    })
    await expect(el).not.toHaveAttribute("data-swiping")
    await expect(el).toHaveAttribute("open", "")
    await expect.poll(() => el.evaluate((el) => getComputedStyle(el).translate)).toBe("none")
  })

  test("pulled up, it resists, and settles back", async ({ page }) => {
    const el = page.locator("ruter-panel")
    const release = await drag(page, -200, { pause: 100 })
    const lift = await el.evaluate((el) => parseFloat(el.style.getPropertyValue("--ruter-panel-swipe-y")))
    expect(lift).toBeLessThan(-10)
    expect(lift).toBeGreaterThan(-40)
    await release()
    await expect(el).not.toHaveAttribute("data-swiping")
    await expect.poll(() => el.evaluate((el) => getComputedStyle(el).translate)).toBe("none")
  })

  test("caught on its way out, it opens again under the finger", async ({ page }) => {
    const changes = await recordEvents(page, "ruter:open-change")
    const el = page.locator("ruter-panel")
    const caught = await page.locator('[data-part="title"]').evaluate(async (title) => {
      const panel = title.closest("ruter-panel")
      panel.querySelector('[data-part="close"]').click()
      await new Promise((resolve) => setTimeout(resolve, 60))
      const { left, top } = title.getBoundingClientRect()
      const below = top - panel.offsetParent.getBoundingClientRect().top - panel.offsetParent.clientTop - title.offsetTop - panel.offsetTop
      title.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 7, isPrimary: true, clientX: left + 10, clientY: top + 5 }))
      const held = parseFloat(panel.style.getPropertyValue("--ruter-panel-swipe-y"))
      const state = { open: panel.open, swiping: panel.hasAttribute("data-swiping"), moved: below > 1, kept: Math.abs(held - below) < 2 }
      // Pushed back up, and let go
      await new Promise((resolve) => setTimeout(resolve, 10))
      const up = { bubbles: true, pointerId: 7, isPrimary: true, clientX: left + 10, clientY: top + 5 - below }
      title.dispatchEvent(new PointerEvent("pointermove", up))
      title.dispatchEvent(new PointerEvent("pointerup", up))
      return state
    })
    expect(caught).toEqual({ open: true, swiping: true, moved: true, kept: true })
    await expect(el).not.toHaveAttribute("data-swiping")
    await expect(el).toHaveAttribute("open", "")
    await expect.poll(() => el.evaluate((el) => getComputedStyle(el).translate)).toBe("none")
    expect(await changes()).toEqual([
      { open: false, reason: "close-press" },
      { open: true, reason: "swipe" }
    ])
  })

  test("on a phone it slides without fading", async ({ page }) => {
    const el = page.locator("ruter-panel")
    await el.evaluate((el) => el.hide())
    await expect(el).toHaveCSS("opacity", "1")
  })

  test("a cancelled swipe springs back", async ({ page }) => {
    await page.evaluate(() => document.addEventListener("ruter:open-change", (e) => e.preventDefault()))
    const el = page.locator("ruter-panel")
    const release = await drag(page, 200, { pause: 200 })
    await release()
    await expect(el).toHaveAttribute("open", "")
    await expect(el).not.toHaveAttribute("data-swiping")
    await expect.poll(() => el.evaluate((el) => getComputedStyle(el).translate)).toBe("none")
  })

  test("a drag that starts on the close button or the content isn't a swipe", async ({ page }) => {
    const el = page.locator("ruter-panel")
    let release = await drag(page, 200, { from: page.locator('[data-part="close"]') })
    await expect(el).not.toHaveAttribute("data-swiping")
    await release()
    release = await drag(page, 200, { from: page.getByText("Lang tekst") })
    await expect(el).not.toHaveAttribute("data-swiping")
    await release()
    await expect(el).toHaveAttribute("open", "")
  })
})

test("a panel beside the map doesn't swipe", async ({ page }) => {
  await mount(page, inMap(panel("open")), { maplibre: true })
  const el = page.locator("ruter-panel")
  const box = await page.locator('[data-part="title"]').boundingBox()
  await page.mouse.move(box.x + 10, box.y + 10)
  await page.mouse.down()
  await page.mouse.move(box.x + 10, box.y + 300, { steps: 8 })
  await expect(el).not.toHaveAttribute("data-swiping")
  await page.mouse.up()
  await expect(el).toHaveAttribute("open", "")
})
