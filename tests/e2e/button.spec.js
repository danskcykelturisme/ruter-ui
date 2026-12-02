import { expect, test } from "@playwright/test"
import { mount } from "./helpers.js"

// <ruter-button>, <ruter-badge> and <ruter-select> are CSS only, so these read
// computed styles off the theme.

const style = (page, selector, props) =>
  page.locator(selector).first().evaluate((el, props) => {
    const cs = getComputedStyle(el)
    return Object.fromEntries(props.map((p) => [p, cs.getPropertyValue(p)]))
  }, props)

// Any CSS colour to rgb(), so token values compare with computed ones
const rgb = (page, css) =>
  page.evaluate((css) => {
    const el = document.createElement("i")
    el.style.color = css
    document.body.append(el)
    const value = getComputedStyle(el).color
    el.remove()
    return value
  }, css)

test("rounded by default; shape=pill opts in, on buttons and selects", async ({ page }) => {
  await mount(
    page,
    `<ruter-button id="a"><button>A</button></ruter-button>
     <ruter-button id="b" shape="pill"><button>B</button></ruter-button>
     <ruter-select id="c"><select><option>C</option></select></ruter-select>
     <ruter-select id="d" shape="pill"><select><option>D</option></select></ruter-select>`
  )
  const radius = (sel) => style(page, sel, ["border-top-left-radius"]).then((s) => s["border-top-left-radius"])
  expect(await radius("#a > button")).toBe("8px")
  expect(await radius("#b > button")).toBe("999px")
  expect(await radius("#c > select")).toBe("8px")
  expect(await radius("#d > select")).toBe("999px")
})

test("color sets the hue, variant how it's applied", async ({ page }) => {
  await mount(
    page,
    `<ruter-button id="plain-outline" variant="outline"><button>A</button></ruter-button>
     <ruter-button id="accent-outline" variant="outline" color="accent"><button>A</button></ruter-button>
     <ruter-button id="danger" color="danger"><button>A</button></ruter-button>
     <ruter-button id="neutral" color="neutral"><button>A</button></ruter-button>
     <ruter-button id="neutral-outline" variant="outline" color="neutral"><button>A</button></ruter-button>
     <ruter-badge id="badge-danger" color="danger">A</ruter-badge>`
  )
  const props = ["color", "border-top-color", "background-color"]
  const [accentStrong, accent, dangerStrong, ink, white] = await Promise.all(
    ["var(--ruter-accent-strong)", "var(--ruter-accent)", "var(--ruter-danger-strong)", "var(--ruter-ink)", "#fff"].map((c) =>
      rgb(page, c)
    )
  )

  const accentOutline = await style(page, "#accent-outline > button", props)
  expect(accentOutline.color).toBe(accentStrong)
  expect(accentOutline["border-top-color"]).toBe(accent)

  const danger = await style(page, "#danger > button", props)
  expect(danger["background-color"]).toBe(dangerStrong)
  expect(danger.color).toBe(white)

  expect((await style(page, "#neutral > button", props))["background-color"]).toBe(ink)
  // neutral only changes primary: the other variants are neutral already
  expect(await style(page, "#neutral-outline > button", props)).toEqual(await style(page, "#plain-outline > button", props))

  const badge = await style(page, "#badge-danger", props)
  expect(badge.color).toBe(dangerStrong)
  expect(badge["border-top-color"]).toBe(dangerStrong)
})

test("outline is filled with the surface, and hover and open tint over it", async ({ page }) => {
  await mount(
    page,
    `<ruter-button id="outline" variant="outline"><button>A</button></ruter-button>
     <ruter-button id="open" variant="outline"><button aria-expanded="true">A</button></ruter-button>
     <ruter-button id="accent" variant="outline" color="accent"><button>A</button></ruter-button>
     <ruter-pills><button data-part="item">A</button></ruter-pills>
     <ruter-select><select><option>A</option></select></ruter-select>`
  )
  const props = ["background-color", "background-image"]
  const [surface, wash, accentSoft] = await Promise.all(
    ["var(--ruter-surface)", "var(--ruter-wash)", "var(--ruter-accent-soft)"].map((c) => rgb(page, c))
  )
  const tint = (c) => `linear-gradient(${c}, ${c})`

  expect(await style(page, "#outline > button", props)).toEqual({ "background-color": surface, "background-image": "none" })
  expect(await style(page, "#open > button", props)).toEqual({ "background-color": surface, "background-image": tint(wash) })
  await page.locator("#outline > button").hover()
  expect(await style(page, "#outline > button", props)).toEqual({ "background-color": surface, "background-image": tint(wash) })
  await page.locator("#accent > button").hover()
  expect(await style(page, "#accent > button", props)).toEqual({ "background-color": surface, "background-image": tint(accentSoft) })

  // Pills and selects stay see-through
  await page.mouse.move(0, 0)
  expect((await style(page, 'ruter-pills [data-part="item"]', props))["background-color"]).toBe("rgba(0, 0, 0, 0)")
  expect((await style(page, "ruter-select > select", props))["background-color"]).toBe("rgba(0, 0, 0, 0)")
})

test("surface matches the map's lock button", async ({ page }) => {
  await mount(
    page,
    `<ruter-button variant="surface"><button>A</button></ruter-button>
     <ruter-map basemap="none" gestures="locked" style="height: 300px"></ruter-map>`,
    { maplibre: true }
  )
  await page.locator('[data-part="lock-icon"]').waitFor()
  const props = ["background-color", "border-top-color", "border-top-width", "box-shadow"]
  expect(await style(page, "ruter-button > button", props)).toEqual(await style(page, '[data-part="lock-icon"]', props))
})

test("square is as wide as it is tall, at every size", async ({ page }) => {
  await mount(
    page,
    ["sm", "md", "lg"]
      .map((size) => `<ruter-button square size="${size}"><button aria-label="x"><ruter-icon data-part="icon" name="x"></ruter-icon></button></ruter-button>`)
      .join("")
  )
  const boxes = await page.locator("ruter-button > button").evaluateAll((els) => els.map((el) => [el.offsetWidth, el.offsetHeight]))
  expect(boxes).toEqual([
    [28, 28],
    [36, 36],
    [44, 44]
  ])
})

test("inset pulls a ghost button out by its padding", async ({ page }) => {
  await mount(
    page,
    `<ruter-button id="all" variant="ghost" inset><button>Text</button></ruter-button>
     <ruter-button id="end" variant="ghost" square inset="top end"><button aria-label="x"><ruter-icon data-part="icon" name="x"></ruter-icon></button></ruter-button>`
  )
  const props = ["margin-top", "margin-right", "margin-bottom", "margin-left"]
  // md: 36px tall, 14px padding, 14px text at 1.4 line height
  expect(await style(page, "#all", props)).toEqual({
    "margin-top": "-8.2px",
    "margin-right": "-14px",
    "margin-bottom": "-8.2px",
    "margin-left": "-14px"
  })
  // square: the space round the 17.5px icon on each side
  expect(await style(page, "#end", props)).toEqual({
    "margin-top": "-9.25px",
    "margin-right": "-9.25px",
    "margin-bottom": "0px",
    "margin-left": "0px"
  })
})

test("pressed, a button takes its hover look and doesn't move, alone or joined in a group", async ({ page }) => {
  await mount(
    page,
    `<ruter-button id="a"><button>A</button></ruter-button>
     <ruter-button-group><ruter-button id="c"><button>C</button></ruter-button><ruter-button><button>D</button></ruter-button></ruter-button-group>`
  )
  const pressed = async (sel) => {
    const button = page.locator(sel)
    const rest = await button.evaluate((el) => getComputedStyle(el).backgroundColor)
    const box = await button.boundingBox()
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    // Past the colour's 0.15s fade
    await page.waitForTimeout(200)
    const held = await button.evaluate((el) => ({ scale: getComputedStyle(el).scale, background: getComputedStyle(el).backgroundColor }))
    await page.mouse.up()
    return { scale: held.scale, changed: held.background !== rest }
  }
  expect(await pressed("#a > button")).toEqual({ scale: "none", changed: true })
  expect(await pressed("#c > button")).toEqual({ scale: "none", changed: true })
})

test("on a touch screen, hover looks don't stick after a tap; the press look shows instead", async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 375, height: 700 } })
  const page = await context.newPage()
  await mount(page, `<ruter-button variant="outline"><button>A</button></ruter-button>`)
  const button = page.locator("ruter-button > button")
  const rest = await button.evaluate((el) => getComputedStyle(el).backgroundColor)
  await button.tap()
  // The tap's hover lands a moment later, after Chromium's fake mouse move.
  await expect.poll(() => button.evaluate((el) => el.matches(":hover"))).toBe(true)
  expect(await button.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(rest)
  await context.close()
})

test("on a touch screen, controls act on a tap and a select is big enough that iOS doesn't zoom into it", async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 375, height: 700 } })
  const page = await context.newPage()
  await mount(
    page,
    `<ruter-button><button>A</button></ruter-button>
     <ruter-select size="sm"><select><option>B</option></select></ruter-select>`
  )
  expect(await style(page, "ruter-button > button", ["touch-action", "user-select"])).toEqual({
    "touch-action": "manipulation",
    "user-select": "none"
  })
  const { "font-size": fontSize } = await style(page, "ruter-select > select", ["font-size"])
  expect(parseFloat(fontSize)).toBeGreaterThanOrEqual(16)
  await context.close()
})

test("pressing shows: under the pointer, a press darkens the hover look, alone, joined, on the map or on", async ({ page }) => {
  await mount(
    page,
    `<ruter-button id="a"><button>A</button></ruter-button>
     <ruter-button id="o" variant="outline" color="danger"><button>O</button></ruter-button>
     <ruter-button-group><ruter-button id="c"><button>C</button></ruter-button><ruter-button><button>D</button></ruter-button></ruter-button-group>
     <ruter-pills><button data-part="item" aria-pressed="true">P</button></ruter-pills>
     <ruter-toggle-group aria-label="Sprog" value="da">
       <button type="button" data-part="item" value="da">DA</button><button type="button" data-part="item" value="en">EN</button>
     </ruter-toggle-group>`
  )
  const look = (sel) => page.locator(sel).evaluate((el) => {
    const cs = getComputedStyle(el)
    return `${cs.backgroundColor} ${cs.backgroundImage}`
  })
  for (const sel of ["#a > button", "#o > button", "#c > button", "ruter-pills [data-part=item]", "ruter-toggle-group [value=da]"]) {
    const box = await page.locator(sel).boundingBox()
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.waitForTimeout(200) // past the hover fade
    const hovered = await look(sel)
    await page.mouse.down()
    const pressed = await look(sel)
    await page.mouse.up()
    expect(pressed, sel).not.toBe(hovered)
    expect(pressed, sel).toContain("linear-gradient")
    await page.mouse.move(0, 0)
  }
})
