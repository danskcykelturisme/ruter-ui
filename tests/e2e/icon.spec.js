import { readdirSync } from "node:fs"
import { expect, test } from "@playwright/test"
import { mount } from "./helpers.js"

test("draws the named icon inline, decorative by default", async ({ page }) => {
  await mount(page, `<p>Søg <ruter-icon name="search"></ruter-icon></p>`)
  const icon = page.locator("ruter-icon")

  await expect(icon.locator('svg[data-part="svg"] path')).toHaveCount(1)
  await expect(icon.locator("svg circle")).toHaveCount(1)
  await expect(icon).toHaveAttribute("aria-hidden", "true")
  await expect(icon).not.toHaveAttribute("role")
})

test("label makes it an image with that name", async ({ page }) => {
  await mount(page, `<button><ruter-icon name="x" label="Luk"></ruter-icon></button>`)

  await expect(page.getByRole("img", { name: "Luk" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Luk" })).toBeVisible()
  await expect(page.locator("ruter-icon")).not.toHaveAttribute("aria-hidden")
})

test("changing name redraws; an unknown name draws nothing", async ({ page }) => {
  await mount(page, `<ruter-icon name="plus"></ruter-icon>`)
  const icon = page.locator("ruter-icon")
  const shapes = () => icon.evaluate((el) => el.querySelector("svg")?.innerHTML ?? "")

  const plus = await shapes()
  await icon.evaluate((el) => el.setAttribute("name", "minus"))
  expect(await shapes()).not.toBe(plus)

  await icon.evaluate((el) => el.setAttribute("name", "no-such-icon"))
  await expect(icon.locator("svg")).toHaveCount(0)
})

test("size and 1em default", async ({ page }) => {
  await mount(page, `
    <p style="font-size: 32px"><ruter-icon id="em" name="info"></ruter-icon></p>
    <ruter-icon id="sm" name="info" size="sm"></ruter-icon>
    <ruter-icon id="lg" name="info" size="lg"></ruter-icon>`)
  const width = (id) => page.locator(`#${id}`).evaluate((el) => el.getBoundingClientRect().width)

  expect(await width("em")).toBe(32)
  expect(await width("sm")).toBe(16)
  expect(await width("lg")).toBe(24)
})

test("bundles every icon in icons/", async ({ page }) => {
  const files = readdirSync("icons").filter((f) => f.endsWith(".svg")).map((f) => f.slice(0, -4)).sort()
  await mount(page, "")
  const names = await page.evaluate(() => customElements.get("ruter-icon").names)
  expect(names).toEqual(files)
})
