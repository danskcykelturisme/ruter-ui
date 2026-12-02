import { expect, test } from "@playwright/test"
import { mount, recordEvents } from "./helpers.js"

const GROUP = (attrs = "", items = ["da", "en", "de"], pressed = []) => `
  <ruter-toggle-group aria-label="Sprog" ${attrs}>
    ${items
      .map((v) => `<button type="button" data-part="item" value="${v}" aria-pressed="${pressed.includes(v)}">${v.toUpperCase()}</button>`)
      .join("\n")}
  </ruter-toggle-group>`

const group = (page) => page.locator("ruter-toggle-group")
const item = (page, name) => page.getByRole("button", { name, exact: true })
const value = (page) => group(page).evaluate((el) => el.value)

async function expectPressed(page, pressed, all = ["DA", "EN", "DE"]) {
  for (const name of all) {
    const on = pressed.includes(name)
    await expect(item(page, name)).toHaveAttribute("aria-pressed", String(on))
    if (on) await expect(item(page, name)).toHaveAttribute("data-pressed", "")
    else await expect(item(page, name)).not.toHaveAttribute("data-pressed")
  }
}

test("single: pressing one unpresses the others, and pressing it again leaves none", async ({ page }) => {
  await mount(page, GROUP('value="da"'))
  const events = await recordEvents(page, "ruter:value-change")
  await expectPressed(page, ["DA"])

  await item(page, "EN").click()
  await expectPressed(page, ["EN"])
  expect(await value(page)).toEqual(["en"])
  await expect(group(page)).toHaveAttribute("value", "en")

  await item(page, "EN").click()
  await expectPressed(page, [])
  expect(await value(page)).toEqual([])

  expect(await events()).toEqual([
    { value: ["en"], reason: "trigger-press" },
    { value: [], reason: "trigger-press" }
  ])
})

test("multiple: items press independently, the value in item order", async ({ page }) => {
  await mount(page, GROUP("multiple"))
  await expect(group(page)).toHaveAttribute("data-multiple", "")
  const events = await recordEvents(page, "ruter:value-change")

  await item(page, "DE").click()
  await item(page, "DA").click()
  await expectPressed(page, ["DA", "DE"])
  expect(await value(page)).toEqual(["da", "de"])

  await item(page, "DE").click()
  await expectPressed(page, ["DA"])
  expect((await events()).map((e) => e.value)).toEqual([["de"], ["da", "de"], ["da"]])
})

test("cancelling ruter:value-change keeps the value", async ({ page }) => {
  await mount(page, GROUP('value="da"'))
  await group(page).evaluate((el) => el.addEventListener("ruter:value-change", (e) => e.preventDefault()))
  await item(page, "EN").click()
  await expectPressed(page, ["DA"])
  expect(await value(page)).toEqual(["da"])
})

test("writing value directly applies it without an event", async ({ page }) => {
  await mount(page, GROUP('value="da"'))
  const events = await recordEvents(page, "ruter:value-change")

  await group(page).evaluate((el) => el.setAttribute("value", "de"))
  await expectPressed(page, ["DE"])
  await group(page).evaluate((el) => (el.value = ["en"]))
  await expectPressed(page, ["EN"])
  await expect(group(page)).toHaveAttribute("value", "en")
  await group(page).evaluate((el) => (el.value = []))
  await expectPressed(page, [])

  expect(await events()).toEqual([])
})

test("server-rendered aria-pressed is the initial value; a value attribute wins over it", async ({ page }) => {
  await mount(page, GROUP("", ["da", "en", "de"], ["en"]))
  expect(await value(page)).toEqual(["en"])
  await expectPressed(page, ["EN"])
  await expect(group(page)).toHaveAttribute("role", "group")
  await expect(group(page)).toHaveAttribute("data-orientation", "horizontal")
  await expect(group(page)).not.toHaveAttribute("data-multiple")

  await mount(page, GROUP('value="de"', ["da", "en", "de"], ["en"]))
  await expectPressed(page, ["DE"])
})

test("an app flipping aria-pressed itself still works", async ({ page }) => {
  await mount(page, GROUP('value="da"'))
  await item(page, "DE").evaluate((b) => {
    for (const other of b.parentElement.children) other.setAttribute("aria-pressed", String(other === b))
  })
  await expect(item(page, "DE")).toHaveAttribute("data-pressed", "")
  await expect(group(page)).toHaveAttribute("value", "de")
  expect(await value(page)).toEqual(["de"])
})

test("items without a value attribute use data-value, else their position", async ({ page }) => {
  await mount(
    page,
    `<ruter-toggle-group aria-label="Sprog">
      <button type="button" data-part="item" data-value="da" aria-pressed="true">DA</button>
      <button type="button" data-part="item">EN</button>
    </ruter-toggle-group>`
  )
  expect(await value(page)).toEqual(["da"])
  await item(page, "EN").click()
  expect(await value(page)).toEqual(["1"])
})

test("arrow keys, Home and End move focus without pressing; one item is in the tab order", async ({ page }) => {
  await mount(page, `<button id="before">before</button>${GROUP('value="en"')}`)
  await page.locator("#before").focus()
  await page.keyboard.press("Tab")
  await expect(item(page, "EN")).toBeFocused()
  await expect(item(page, "DA")).toHaveAttribute("tabindex", "-1")

  await page.keyboard.press("ArrowRight")
  await expect(item(page, "DE")).toBeFocused()
  await expect(item(page, "DE")).toHaveAttribute("tabindex", "0")
  await expect(item(page, "EN")).toHaveAttribute("tabindex", "-1")
  await page.keyboard.press("ArrowRight") // loops by default
  await expect(item(page, "DA")).toBeFocused()
  await page.keyboard.press("ArrowLeft")
  await expect(item(page, "DE")).toBeFocused()
  await page.keyboard.press("Home")
  await expect(item(page, "DA")).toBeFocused()
  await page.keyboard.press("End")
  await expect(item(page, "DE")).toBeFocused()
  await expectPressed(page, ["EN"])

  await page.keyboard.press("Space")
  await expectPressed(page, ["DE"])
  await page.keyboard.press("Enter")
  await expectPressed(page, [])
})

test("vertical groups use the up and down arrows; loop-focus=false stops at the ends", async ({ page }) => {
  await mount(page, GROUP('orientation="vertical" loop-focus="false"'))
  await expect(group(page)).toHaveAttribute("data-orientation", "vertical")
  await item(page, "DA").focus()

  await page.keyboard.press("ArrowRight")
  await expect(item(page, "DA")).toBeFocused()
  await page.keyboard.press("ArrowUp")
  await expect(item(page, "DA")).toBeFocused()
  await page.keyboard.press("ArrowDown")
  await page.keyboard.press("ArrowDown")
  await expect(item(page, "DE")).toBeFocused()
  await page.keyboard.press("ArrowDown")
  await expect(item(page, "DE")).toBeFocused()

  const box = await group(page).boundingBox()
  expect(box.height).toBeGreaterThan(box.width)
})

test("a disabled item can't be pressed and is skipped by the arrow keys", async ({ page }) => {
  await mount(
    page,
    `<ruter-toggle-group aria-label="Sprog" value="da">
      <button type="button" data-part="item" value="da">DA</button>
      <button type="button" data-part="item" value="en" aria-disabled="true">EN</button>
      <button type="button" data-part="item" value="de" disabled>DE</button>
      <button type="button" data-part="item" value="sv">SV</button>
    </ruter-toggle-group>`
  )
  const events = await recordEvents(page, "ruter:value-change")
  await expect(item(page, "EN")).toHaveAttribute("data-disabled", "")
  await expect(item(page, "DE")).toHaveAttribute("data-disabled", "")
  await expect(item(page, "DA")).not.toHaveAttribute("data-disabled")

  await item(page, "EN").click({ force: true }) // Playwright waits for aria-disabled items to enable
  expect(await value(page)).toEqual(["da"])
  expect(await events()).toEqual([])

  await item(page, "DA").focus()
  await page.keyboard.press("ArrowRight")
  await expect(item(page, "SV")).toBeFocused()
})

test("a disabled group ignores presses until it's enabled again", async ({ page }) => {
  await mount(page, GROUP('value="da" disabled'))
  await expect(group(page)).toHaveAttribute("data-disabled", "")
  await expect(item(page, "EN")).toHaveAttribute("aria-disabled", "true")
  await expect(item(page, "EN")).toHaveAttribute("data-disabled", "")

  await item(page, "EN").click({ force: true })
  expect(await value(page)).toEqual(["da"])

  await group(page).evaluate((el) => (el.disabled = false))
  await expect(group(page)).not.toHaveAttribute("data-disabled")
  await expect(item(page, "EN")).not.toHaveAttribute("aria-disabled")
  await expect(item(page, "EN")).not.toHaveAttribute("data-disabled")
  await item(page, "EN").click()
  expect(await value(page)).toEqual(["en"])
})

test("a radio-based group is left alone", async ({ page }) => {
  await mount(
    page,
    `<ruter-toggle-group role="radiogroup" aria-label="Kortlag">
      <label data-part="item"><input type="radio" name="layer" value="a" checked>A</label>
      <label data-part="item"><input type="radio" name="layer" value="b">B</label>
    </ruter-toggle-group>`
  )
  const events = await recordEvents(page, "ruter:value-change")
  await page.getByText("B", { exact: true }).click()
  await expect(page.getByRole("radio", { name: "B" })).toBeChecked()
  await expect(group(page)).toHaveAttribute("role", "radiogroup")
  await expect(group(page)).not.toHaveAttribute("data-orientation")
  await expect(page.locator("label[tabindex], label[aria-pressed]")).toHaveCount(0)
  expect(await events()).toEqual([])
})

test("a tab list is left alone: the app selects tabs with aria-selected", async ({ page }) => {
  await mount(
    page,
    `<ruter-toggle-group role="tablist" aria-label="Rute">
      <button type="button" role="tab" data-part="item" aria-selected="false" tabindex="-1">Vejtype</button>
      <button type="button" role="tab" data-part="item" aria-selected="true" tabindex="0">Belægning</button>
    </ruter-toggle-group>`
  )
  const events = await recordEvents(page, "ruter:value-change")
  const tab = (name) => page.getByRole("tab", { name })
  await expect(group(page)).toHaveAttribute("role", "tablist")
  await expect(group(page)).not.toHaveAttribute("data-orientation")
  await expect(page.locator("[role=tab][aria-pressed], [role=tab][data-pressed]")).toHaveCount(0)
  await expect(tab("Belægning")).toHaveAttribute("tabindex", "0")
  await expect(tab("Vejtype")).toHaveAttribute("tabindex", "-1")

  await tab("Vejtype").click()
  await page.keyboard.press("ArrowRight")
  await expect(page.locator("[role=tab][aria-pressed], [role=tab][data-pressed]")).toHaveCount(0)
  await expect(tab("Vejtype")).toBeFocused()
  expect(await events()).toEqual([])
})

test("a link-based group and a group of forms are left alone", async ({ page }) => {
  await mount(
    page,
    `<ruter-toggle-group id="links" aria-label="Visning">
      <a data-part="item" href="#kort" aria-current="page">Kort</a>
      <a data-part="item" href="#liste">Liste</a>
    </ruter-toggle-group>
    <ruter-toggle-group id="forms" aria-label="Sprog">
      <form onsubmit="return false"><button data-part="item" name="language" value="da" aria-pressed="true">DA</button></form>
      <form onsubmit="return false"><button data-part="item" name="language" value="en" aria-pressed="false">EN</button></form>
    </ruter-toggle-group>`
  )
  const events = await recordEvents(page, "ruter:value-change")
  for (const id of ["links", "forms"]) {
    const el = page.locator(`#${id}`)
    await expect(el).not.toHaveAttribute("role")
    await expect(el).not.toHaveAttribute("data-orientation")
  }
  await expect(page.locator("#links a[tabindex], #forms button[tabindex], #forms [data-pressed]")).toHaveCount(0)

  await item(page, "EN").click()
  await expect(item(page, "EN")).toHaveAttribute("aria-pressed", "false")
  await page.getByRole("link", { name: "Liste" }).click()
  await expect(page.getByRole("link", { name: "Kort" })).toHaveAttribute("aria-current", "page")
  expect(await events()).toEqual([])
})

test.describe("sliding highlight", () => {
  // Where the track's highlight is (its ::before), and the item it should be under
  const highlight = (page) =>
    group(page).evaluate((el) => {
      const cs = getComputedStyle(el, "::before")
      return { on: el.hasAttribute("data-indicator"), translate: cs.translate, width: cs.width }
    })
  const under = (page, name) =>
    item(page, name).evaluate((el) => ({ on: true, translate: `${el.offsetLeft}px ${el.offsetTop}px`, width: `${el.offsetWidth}px` }))

  test("sits under the pressed item, and slides to the next one pressed", async ({ page }) => {
    await mount(page, GROUP("", ["da", "en", "de"], ["da"]))
    await expect.poll(() => highlight(page)).toEqual(await under(page, "DA"))
    // The item's own fill gives way to the track's
    await expect(item(page, "DA")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")

    await item(page, "DE").click()
    const during = await highlight(page)
    expect(during.translate).not.toBe((await under(page, "DE")).translate) // on its way
    await expect.poll(() => highlight(page)).toEqual(await under(page, "DE"))
  })

  test("follows a radio group's checked item", async ({ page }) => {
    await mount(
      page,
      `<ruter-toggle-group role="radiogroup" aria-label="Kortlag">
        <label data-part="item"><input type="radio" name="layer" value="a" checked>Kort</label>
        <label data-part="item"><input type="radio" name="layer" value="b">Satellit</label>
      </ruter-toggle-group>`
    )
    const radioItem = (name) => page.locator("label", { hasText: name })
    const at = (name) => radioItem(name).evaluate((el) => `${el.offsetLeft}px ${el.offsetTop}px`)
    await expect.poll(() => highlight(page).then((h) => h.translate)).toBe(await at("Kort"))
    await radioItem("Satellit").click()
    await expect.poll(() => highlight(page).then((h) => h.translate)).toBe(await at("Satellit"))
  })

  test("with none or several on, each item fills on its own", async ({ page }) => {
    await mount(page, GROUP("multiple", ["da", "en", "de"], ["da", "en"]))
    await expect(group(page)).not.toHaveAttribute("data-indicator")
    await expect(item(page, "DA")).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
    await item(page, "DA").click()
    await item(page, "EN").click()
    await expect(group(page)).not.toHaveAttribute("data-indicator")
  })

  test("with reduced motion it jumps", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    await mount(page, GROUP("", ["da", "en", "de"], ["da"]))
    await expect.poll(() => highlight(page)).toEqual(await under(page, "DA"))
    await item(page, "DE").click()
    expect(await highlight(page)).toEqual(await under(page, "DE"))
  })
})
