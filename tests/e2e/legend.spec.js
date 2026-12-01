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
