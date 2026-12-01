import { expect, test } from "@playwright/test"
import { mount, recordEvents } from "./helpers.js"

const item = (id, title) => `
  <details data-part="item" id="${id}">
    <summary data-part="trigger">${title}<span data-part="marker"></span></summary>
    <div data-part="content"><p>${title} body</p></div>
  </details>`

const ACCORDION = (attrs = "") => `
  <ruter-accordion ${attrs}>${item("one", "One")}${item("two", "Two")}${item("three", "Three")}</ruter-accordion>
  <a id="link" href="#three">Go to three</a>`

const isOpen = (page, id) => page.locator(`#${id}`).evaluate((el) => el.open)

test("by default one item is open at a time", async ({ page }) => {
  await mount(page, ACCORDION())
  await page.getByText("One", { exact: true }).click()
  await page.getByText("Two", { exact: true }).click()

  expect(await isOpen(page, "one")).toBe(false)
  expect(await isOpen(page, "two")).toBe(true)
})

test("with multiple, items open independently", async ({ page }) => {
  await mount(page, ACCORDION("multiple"))
  await page.getByText("One", { exact: true }).click()
  await page.getByText("Two", { exact: true }).click()

  expect(await isOpen(page, "one")).toBe(true)
  expect(await isOpen(page, "two")).toBe(true)
})

test("adding multiple at runtime lets items open independently", async ({ page }) => {
  await mount(page, ACCORDION())
  await page.locator("ruter-accordion").evaluate((el) => el.setAttribute("multiple", ""))
  await page.getByText("One", { exact: true }).click()
  await page.getByText("Two", { exact: true }).click()

  expect(await isOpen(page, "one")).toBe(true)
  expect(await isOpen(page, "two")).toBe(true)
})

test("toggling fires ruter:accordion-toggle", async ({ page }) => {
  await mount(page, ACCORDION())
  const events = await recordEvents(page, "ruter:accordion-toggle")
  await page.getByText("One", { exact: true }).click()
  await page.getByText("One", { exact: true }).click()

  await expect.poll(events).toEqual([
    { item: "one", open: true },
    { item: "one", open: false }
  ])
})

test("a link to an item opens it and marks it targeted", async ({ page }) => {
  await mount(page, ACCORDION())
  await page.locator("#link").click()

  await expect.poll(() => isOpen(page, "three")).toBe(true)
  await expect(page.locator("#three")).toHaveAttribute("data-state", "targeted")
})

test("the trigger isn't text-selectable and a closed item collapses to its trigger", async ({ page }) => {
  await mount(page, ACCORDION())
  const one = page.locator("#one")
  const trigger = one.locator("summary")

  expect(await trigger.evaluate((el) => getComputedStyle(el).userSelect)).toBe("none")

  await trigger.click()
  await expect.poll(() => one.evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThan(
    (await trigger.boundingBox()).height + 20
  )

  await trigger.click()
  // Nothing of the content (its spacing included) is left once the slide ends.
  await expect
    .poll(async () => (await one.boundingBox()).height - (await trigger.boundingBox()).height)
    .toBeLessThanOrEqual(1)
})
