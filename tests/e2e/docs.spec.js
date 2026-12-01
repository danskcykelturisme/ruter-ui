import { readdirSync } from "node:fs"
import { expect, test } from "@playwright/test"

// Every docs page uses its components in each markup variant, so loading them
// all catches renames, broken imports and bundling mistakes. Requests outside
// the dev server (basemap, tiles) are blocked to keep the test offline.

const pages = [
  ...readdirSync("demo").filter((f) => f.endsWith(".html")),
  ...readdirSync("demo/components")
    .filter((f) => f.endsWith(".html"))
    .map((f) => `components/${f}`)
]

// CSS-only components are never registered
const CSS_ONLY = ["ruter-map-controls", "ruter-badge", "ruter-button", "ruter-button-group", "ruter-card", "ruter-pills", "ruter-toggle-group", "ruter-select"]

for (const path of pages) {
  test(`docs: ${path}`, async ({ page, baseURL }) => {
    const errors = []
    page.on("pageerror", (error) => errors.push(error.message))
    page.on("response", (response) => {
      if (response.url().startsWith(baseURL) && response.status() >= 400) {
        errors.push(`${response.status()} ${response.url()}`)
      }
    })
    await page.route((url) => !url.href.startsWith(baseURL), (route) => route.abort())

    await page.goto(`/demo/${path}`)
    await page.waitForFunction(() => customElements.get("ruter-dropdown-menu"))

    const undefinedElements = await page.evaluate(
      (cssOnly) =>
        [...document.querySelectorAll(":not(:defined)")]
          .map((el) => el.localName)
          .filter((name) => name.startsWith("ruter-") && !cssOnly.includes(name)),
      CSS_ONLY
    )
    expect(undefinedElements, "every ruter-* element is defined").toEqual([])

    // The shell: sidebar with this page marked, code under every preview
    await expect(page.locator('.docs-sidebar a[aria-current="page"]')).toHaveCount(1)
    const previews = await page.locator(".preview").count()
    await expect(page.locator(".preview + .docs-code")).toHaveCount(previews)

    expect(errors).toEqual([])
  })
}
