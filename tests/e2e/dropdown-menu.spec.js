import { expect, test } from "@playwright/test"
import { mount, recordEvents } from "./helpers.js"

const MENU = `
  <button id="before">Before</button>
  <ruter-dropdown-menu>
    <ruter-button variant="ghost">
      <button type="button" data-part="trigger">Ruter <span data-part="chevron"></span></button>
    </ruter-button>
    <div data-part="content">
      <a data-part="item" href="#national">National</a>
      <button type="button" data-part="item" aria-disabled="true">Disabled</button>
      <a data-part="item" href="#regional">Regional</a>
    </div>
  </ruter-dropdown-menu>
  <button id="after">After</button>
`

test.beforeEach(async ({ page }) => {
  await mount(page, MENU)
})

test("wires the trigger to the content and starts closed", async ({ page }) => {
  const menu = page.locator("ruter-dropdown-menu")
  const trigger = page.locator('[data-part="trigger"]')
  const content = page.locator('[data-part="content"]')

  await expect(menu).toHaveAttribute("data-state", "closed")
  await expect(trigger).toHaveAttribute("aria-expanded", "false")
  await expect(trigger).toHaveAttribute("aria-controls", await content.getAttribute("id"))
  await expect(content).toBeHidden()
})

test("a click opens and closes it, firing ruter:dropdown-menu-toggle", async ({ page }) => {
  const events = await recordEvents(page, "ruter:dropdown-menu-toggle")
  const trigger = page.locator('[data-part="trigger"]')

  await trigger.click()
  await expect(page.locator("ruter-dropdown-menu")).toHaveAttribute("data-state", "open")
  await expect(trigger).toHaveAttribute("aria-expanded", "true")
  await expect(page.locator('[data-part="content"]')).toBeVisible()

  await trigger.click()
  await expect(page.locator("ruter-dropdown-menu")).toHaveAttribute("data-state", "closed")
  await expect.poll(events).toEqual([{ open: true }, { open: false }])
})

test("arrow keys open at the first or last item and skip disabled items", async ({ page }) => {
  await page.locator('[data-part="trigger"]').focus()
  await page.keyboard.press("ArrowDown")
  await expect(page.getByRole("link", { name: "National" })).toBeFocused()

  await page.keyboard.press("ArrowDown")
  await expect(page.getByRole("link", { name: "Regional" })).toBeFocused()

  await page.keyboard.press("ArrowDown") // wraps
  await expect(page.getByRole("link", { name: "National" })).toBeFocused()

  await page.keyboard.press("End")
  await expect(page.getByRole("link", { name: "Regional" })).toBeFocused()
  await page.keyboard.press("Home")
  await expect(page.getByRole("link", { name: "National" })).toBeFocused()

  await page.keyboard.press("Escape")
  await page.keyboard.press("ArrowUp")
  await expect(page.getByRole("link", { name: "Regional" })).toBeFocused()
})

test("Escape closes and returns focus to the trigger", async ({ page }) => {
  const trigger = page.locator('[data-part="trigger"]')
  await trigger.focus()
  await page.keyboard.press("ArrowDown")
  await page.keyboard.press("Escape")

  await expect(page.locator("ruter-dropdown-menu")).toHaveAttribute("data-state", "closed")
  await expect(trigger).toBeFocused()
})

test("choosing an item fires ruter:dropdown-menu-select and closes", async ({ page }) => {
  const events = await recordEvents(page, "ruter:dropdown-menu-select")
  await page.locator('[data-part="trigger"]').click()
  await page.getByRole("link", { name: "Regional" }).click()

  await expect.poll(events).toEqual([{ item: "Regional" }])
  await expect(page.locator("ruter-dropdown-menu")).toHaveAttribute("data-state", "closed")
})

test("a disabled item does nothing", async ({ page }) => {
  const events = await recordEvents(page, "ruter:dropdown-menu-select")
  await page.locator('[data-part="trigger"]').click()
  // force: Playwright won't click an aria-disabled element otherwise, but a user can
  await page.getByRole("button", { name: "Disabled" }).click({ force: true })

  await expect(page.locator("ruter-dropdown-menu")).toHaveAttribute("data-state", "open")
  expect(await events()).toEqual([])
})

test("tabbing out closes it", async ({ page }) => {
  await page.locator('[data-part="trigger"]').focus()
  await page.keyboard.press("ArrowDown")
  await page.getByRole("link", { name: "Regional" }).focus()
  await page.keyboard.press("Tab")

  await expect(page.locator("ruter-dropdown-menu")).toHaveAttribute("data-state", "closed")
})

test("leaves the trigger's look to the trigger", async ({ page }) => {
  const trigger = page.locator('[data-part="trigger"]')
  // A ghost <ruter-button>: transparent until hovered, then the hover look while open
  await expect(trigger).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
  await trigger.click()
  await page.mouse.move(0, 0)
  await expect(trigger).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
})

test("a native trigger with aria-disabled does not open", async ({ page }) => {
  const trigger = page.locator('[data-part="trigger"]')
  await trigger.evaluate((el) => el.setAttribute("aria-disabled", "true"))
  await trigger.click({ force: true }) // Playwright skips aria-disabled elements; a user doesn't
  await trigger.press("ArrowDown")
  await expect(page.locator("ruter-dropdown-menu")).toHaveAttribute("data-state", "closed")
})

test.describe("a trigger that isn't a button", () => {
  const BADGE_MENU = `
    <ruter-dropdown-menu>
      <ruter-badge data-part="trigger">Sjælland <span data-part="chevron"></span></ruter-badge>
      <div data-part="content">
        <a data-part="item" href="#fyn">Fyn</a>
        <a data-part="item" href="#jylland">Jylland</a>
      </div>
    </ruter-dropdown-menu>
    <button id="after">After</button>
  `

  test.beforeEach(async ({ page }) => {
    await mount(page, BADGE_MENU)
  })

  test("becomes a focusable button", async ({ page }) => {
    const trigger = page.locator('[data-part="trigger"]')
    await expect(trigger).toHaveAttribute("role", "button")
    await expect(trigger).toHaveAttribute("tabindex", "0")
    await expect(trigger).toHaveAttribute("aria-expanded", "false")
    await expect(page.getByRole("button", { name: "Sjælland" })).toHaveCount(1)
  })

  test("keeps its own role and tabindex", async ({ page }) => {
    await mount(
      page,
      `<ruter-dropdown-menu>
        <span data-part="trigger" role="link" tabindex="-1">Ruter</span>
        <div data-part="content"><a data-part="item" href="#a">A</a></div>
      </ruter-dropdown-menu>`
    )
    const trigger = page.locator('[data-part="trigger"]')
    await expect(trigger).toHaveAttribute("role", "link")
    await expect(trigger).toHaveAttribute("tabindex", "-1")
  })

  test("a click opens it and a second click closes it", async ({ page }) => {
    const events = await recordEvents(page, "ruter:dropdown-menu-toggle")
    const menu = page.locator("ruter-dropdown-menu")
    const trigger = page.locator('[data-part="trigger"]')

    await trigger.click()
    await expect(menu).toHaveAttribute("data-state", "open")
    await expect(trigger).toHaveAttribute("aria-expanded", "true")
    await expect(page.locator('[data-part="content"]')).toBeVisible()

    // Light dismiss closes it on the way: the click mustn't reopen it
    await trigger.click()
    await expect(menu).toHaveAttribute("data-state", "closed")
    await expect.poll(events).toEqual([{ open: true }, { open: false }])
  })

  test("a click outside closes it", async ({ page }) => {
    await page.locator('[data-part="trigger"]').click()
    await page.locator("#after").click()
    await expect(page.locator("ruter-dropdown-menu")).toHaveAttribute("data-state", "closed")
  })

  test("Enter and Space toggle it; arrow keys and Escape work as for a button", async ({ page }) => {
    const menu = page.locator("ruter-dropdown-menu")
    const trigger = page.locator('[data-part="trigger"]')
    await trigger.focus()

    await page.keyboard.press("Enter")
    await expect(menu).toHaveAttribute("data-state", "open")
    await page.keyboard.press("Enter")
    await expect(menu).toHaveAttribute("data-state", "closed")
    await page.keyboard.press(" ")
    await expect(menu).toHaveAttribute("data-state", "open")
    await page.keyboard.press(" ")
    await expect(menu).toHaveAttribute("data-state", "closed")

    await page.keyboard.press("ArrowDown")
    await expect(page.getByRole("link", { name: "Fyn" })).toBeFocused()
    await page.keyboard.press("Escape")
    await expect(menu).toHaveAttribute("data-state", "closed")
    await expect(trigger).toBeFocused()
  })

  test("aria-disabled stops it opening", async ({ page }) => {
    const trigger = page.locator('[data-part="trigger"]')
    await trigger.evaluate((el) => el.setAttribute("aria-disabled", "true"))
    await trigger.click({ force: true })
    await trigger.press("Enter")
    await trigger.press("ArrowDown")
    await expect(page.locator("ruter-dropdown-menu")).toHaveAttribute("data-state", "closed")
  })
})
