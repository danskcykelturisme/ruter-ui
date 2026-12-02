import { expect, test } from "@playwright/test"
import { mount, recordEvents } from "./helpers.js"

test("renders a scale's entries in the page's language", async ({ page }) => {
  await mount(page, `<ruter-legend scale="suitability" reverse></ruter-legend>`)
  const legend = page.locator("ruter-legend")

  await expect(legend).toHaveAttribute("data-kind", "step")
  await expect(legend.locator('[data-part="heading"]')).toHaveText("Beskaffenhed")
  await expect(legend.locator('[data-part="item"]').first()).toHaveAttribute("data-key", "lovely")
  await expect(legend.locator('[data-part="label"]').first()).toHaveText("Dejligt")
})

test("follows lang", async ({ page }) => {
  await mount(page, `<div lang="en"><ruter-legend scale="suitability" no-heading></ruter-legend></div>`)
  const legend = page.locator("ruter-legend")

  await expect(legend.locator('[data-part="heading"]')).toHaveCount(0)
  await expect(legend.locator('[data-part="label"]').first()).toHaveText("Illegal")
})

test("as a filter, a toggle fires ruter:legend-change with the hidden keys", async ({ page }) => {
  await mount(page, `<ruter-legend scale="suitability" toggle keys="nice lovely"></ruter-legend>`)
  const events = await recordEvents(page, "ruter:legend-change")
  const nice = page.locator('[data-key="nice"]')

  await expect(nice).toHaveAttribute("data-state", "on")
  await expect(page.locator('[data-key="illegal"]')).toHaveAttribute("data-state", "off")

  await nice.locator('[data-part="toggle"]').click()
  await expect(nice).toHaveAttribute("data-state", "off")
  await expect(nice.locator('[data-part="toggle"]')).toHaveAttribute("aria-pressed", "false")

  const [detail] = await events()
  expect(detail.keys).toEqual(["lovely"])
  expect(detail.hidden).toContain("nice")
  expect(detail.hidden).not.toContain("lovely")
})

test("toggling the last key off leaves every item off", async ({ page }) => {
  await mount(page, `<ruter-legend scale="suitability" toggle keys="lovely"></ruter-legend>`)
  const legend = page.locator("ruter-legend")
  const events = await recordEvents(page, "ruter:legend-change")

  await page.locator('[data-key="lovely"] [data-part="toggle"]').click()

  await expect(legend).toHaveAttribute("keys", "")
  await expect(legend.locator('[data-state="on"]')).toHaveCount(0)
  await expect(legend.locator('[aria-pressed="true"]')).toHaveCount(0)
  const [detail] = await events()
  expect(detail.keys).toEqual([])
  expect(detail.hidden).toContain("lovely")
})

test("without keys every item is on", async ({ page }) => {
  await mount(page, `<ruter-legend scale="suitability" toggle></ruter-legend>`)
  const legend = page.locator("ruter-legend")

  await expect(legend.locator('[data-state="off"]')).toHaveCount(0)
  await legend.evaluate((el) => el.setAttribute("keys", ""))
  await expect(legend.locator('[data-state="on"]')).toHaveCount(0)
  await legend.evaluate((el) => el.removeAttribute("keys"))
  await expect(legend.locator('[data-state="off"]')).toHaveCount(0)
})

test("ruter:value-change asks before a toggle applies, with the keys that would be on", async ({ page }) => {
  await mount(page, `<ruter-legend scale="suitability" reverse toggle keys="lovely neutral"></ruter-legend>`)
  const legend = page.locator("ruter-legend")
  const changes = await recordEvents(page, "ruter:value-change")
  const legendChanges = await recordEvents(page, "ruter:legend-change")

  // In the legend's order, as keys is written
  await page.locator('[data-key="nice"] [data-part="toggle"]').click()
  await expect(legend).toHaveAttribute("keys", "lovely nice neutral")
  expect(await changes()).toEqual([{ value: ["lovely", "nice", "neutral"], reason: "trigger-press" }])

  // Cancelled: keys stay, no legend-change
  await page.evaluate(() => document.addEventListener("ruter:value-change", (e) => e.preventDefault()))
  await page.locator('[data-key="lovely"] [data-part="toggle"]').click()
  await expect(legend).toHaveAttribute("keys", "lovely nice neutral")
  await expect(page.locator('[data-key="lovely"]')).toHaveAttribute("data-state", "on")
  expect(await changes()).toHaveLength(2)
  expect(await legendChanges()).toHaveLength(1)

  // The app setting keys itself fires nothing
  await legend.evaluate((el) => el.setAttribute("keys", "illegal"))
  await expect(page.locator('[data-key="illegal"]')).toHaveAttribute("data-state", "on")
  expect(await changes()).toHaveLength(2)
})

test("data-pressed marks toggles that are on, and data-orientation the layout", async ({ page }) => {
  await mount(page, `<ruter-legend scale="suitability" toggle keys="nice"></ruter-legend><ruter-legend id="plain" orientation="horizontal"></ruter-legend>`)
  const legend = page.locator("ruter-legend").first()

  await expect(legend).toHaveAttribute("data-orientation", "vertical")
  await expect(page.locator("#plain")).toHaveAttribute("data-orientation", "horizontal")
  await expect(legend.locator("[data-pressed]")).toHaveCount(2) // the item and its toggle
  await expect(legend.locator('[data-key="nice"]')).toHaveAttribute("data-pressed", "")
  await expect(legend.locator('[data-key="nice"] [data-part="toggle"]')).toHaveAttribute("data-pressed", "")

  await legend.locator('[data-key="nice"] [data-part="toggle"]').click()
  await expect(legend.locator("[data-pressed]")).toHaveCount(0)
  // Without toggle nothing is pressed
  await expect(page.locator("#plain [data-pressed]")).toHaveCount(0)
})

test.describe("roving focus", () => {
  const toggle = (page, key) => page.locator(`[data-key="${key}"] [data-part="toggle"]`)
  const focusedKey = (page) => page.evaluate(() => document.activeElement.closest("[data-key]")?.dataset.key)

  test("the list is a group named by the heading, with one toggle in the tab order", async ({ page }) => {
    await mount(page, `<button id="before">Before</button><ruter-legend scale="suitability" toggle></ruter-legend><button id="after">After</button>`)
    const group = page.getByRole("group", { name: "Beskaffenhed" })
    await expect(group).toBeVisible()
    await expect(group.getByRole("button")).toHaveCount(7)
    await expect(page.locator('[data-part="toggle"][tabindex="0"]')).toHaveCount(1)

    await page.locator("#before").focus()
    await page.keyboard.press("Tab")
    expect(await focusedKey(page)).toBe("illegal")
    await page.keyboard.press("Tab")
    await expect(page.locator("#after")).toBeFocused()
  })

  test("arrow keys move between toggles and loop; Home and End jump; the tab stop follows", async ({ page }) => {
    await mount(page, `<button id="before">Before</button><ruter-legend scale="suitability" toggle></ruter-legend><button id="after">After</button>`)
    await toggle(page, "illegal").focus()

    await page.keyboard.press("ArrowDown")
    expect(await focusedKey(page)).toBe("unsafe")
    await page.keyboard.press("ArrowRight")
    expect(await focusedKey(page)).toBe("unpleasant")
    await page.keyboard.press("ArrowUp")
    await page.keyboard.press("ArrowLeft")
    expect(await focusedKey(page)).toBe("illegal")
    await page.keyboard.press("ArrowUp")
    expect(await focusedKey(page)).toBe("lovely")
    await page.keyboard.press("ArrowDown")
    expect(await focusedKey(page)).toBe("illegal")
    await page.keyboard.press("End")
    expect(await focusedKey(page)).toBe("lovely")
    await page.keyboard.press("Home")
    expect(await focusedKey(page)).toBe("illegal")

    // Space presses the focused toggle; the arrows don't
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("Space")
    await expect(page.locator('[data-key="unsafe"]')).toHaveAttribute("data-state", "off")
    await expect(page.locator('[data-key="illegal"]')).toHaveAttribute("data-state", "on")

    // Tabbing away and back returns to the toggle last focused
    await page.keyboard.press("Tab")
    await expect(page.locator("#after")).toBeFocused()
    await page.keyboard.press("Shift+Tab")
    expect(await focusedKey(page)).toBe("unsafe")
    await expect(toggle(page, "unsafe")).toHaveAttribute("tabindex", "0")
    await expect(toggle(page, "illegal")).toHaveAttribute("tabindex", "-1")
  })

  test('loop-focus="false" stops at the ends', async ({ page }) => {
    await mount(page, `<ruter-legend scale="suitability" toggle loop-focus="false"></ruter-legend>`)
    await toggle(page, "illegal").focus()
    await page.keyboard.press("ArrowUp")
    expect(await focusedKey(page)).toBe("illegal")
    await page.keyboard.press("End")
    await page.keyboard.press("ArrowDown")
    expect(await focusedKey(page)).toBe("lovely")
  })

  test("in a right-to-left page, Left moves forward", async ({ page }) => {
    await mount(page, `<div dir="rtl"><ruter-legend scale="suitability" toggle orientation="horizontal"></ruter-legend></div>`)
    await toggle(page, "illegal").focus()
    await page.keyboard.press("ArrowLeft")
    expect(await focusedKey(page)).toBe("unsafe")
  })

  test("without a heading, the list is named by the scale's label", async ({ page }) => {
    await mount(page, `<ruter-legend scale="suitability" toggle no-heading></ruter-legend><ruter-legend scale="traffic" id="plain"></ruter-legend>`)
    await expect(page.getByRole("group", { name: "Beskaffenhed" })).toBeVisible()
    // Without toggle it stays a list, named by its heading
    await expect(page.locator("#plain").getByRole("list")).toHaveAccessibleName(/.+/)
    await expect(page.locator("#plain [data-part='toggle']")).toHaveCount(0)
  })
})
