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

test("the chevron is the chevron-down icon in the text colour, and turns over while open", async ({ page }) => {
  const chevron = page.locator('[data-part="chevron"]')
  const style = () =>
    chevron.evaluate((el) => {
      const cs = getComputedStyle(el)
      return {
        mask: cs.maskImage || cs.webkitMaskImage,
        width: parseFloat(cs.width),
        fontSize: parseFloat(cs.fontSize),
        background: cs.backgroundColor,
        color: cs.color,
        transform: cs.transform
      }
    })

  const closed = await style()
  expect(closed.mask).toContain("m6 9 6 6 6-6")
  expect(closed.width).toBeCloseTo(closed.fontSize * 1.25, 1)
  expect(closed.background).toBe(closed.color)

  await page.locator('[data-part="trigger"]').click()
  await expect.poll(async () => (await style()).transform).toBe("matrix(-1, 0, 0, -1, 0, 0)")
})

// getComputedStyle reports the author colours even where forced colours paint
// over them, so compare pixels: each icon must change the picture when hidden.
test("masked icons stay visible in forced colours", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" })
  await mount(
    page,
    `<div style="padding: 8px; width: 320px">
      <ruter-dropdown-menu>
        <button type="button" data-part="trigger">Ruter <span data-part="chevron"></span></button>
        <div data-part="content"><a data-part="item" href="#a">A</a></div>
      </ruter-dropdown-menu>
      <ruter-accordion>
        <details data-part="item"><summary data-part="trigger">Q <span data-part="marker"></span></summary><div data-part="content">A</div></details>
      </ruter-accordion>
      <ruter-select><select aria-label="Region"><option>Fyn</option></select></ruter-select>
    </div>`
  )
  const icons = {
    chevron: { shoot: "ruter-dropdown-menu [data-part=trigger]", hide: "[data-part=chevron]" },
    marker: { shoot: "ruter-accordion summary", hide: "[data-part=marker]" },
    select: { shoot: "ruter-select", hide: "ruter-select", pseudo: "::after" }
  }
  for (const [name, { shoot, hide, pseudo }] of Object.entries(icons)) {
    const before = await page.locator(shoot).screenshot()
    const style = await page.addStyleTag({ content: `${hide}${pseudo ?? ""} { visibility: hidden !important }` })
    const after = await page.locator(shoot).screenshot()
    await style.evaluate((el) => el.remove())
    expect(before.equals(after), `${name} draws nothing in forced colours`).toBe(false)
  }
})

test.describe("placement", () => {
  // A menu with its trigger at (x, y) in the viewport, and the rects of both once open.
  const place = async (page, attrs, { x = 400, y = 300, dir = "ltr" } = {}) => {
    await mount(
      page,
      `<div dir="${dir}" style="position: fixed; left: ${x}px; top: ${y}px">
        <ruter-dropdown-menu ${attrs}>
          <button type="button" data-part="trigger" style="width: 100px; height: 40px">Ruter</button>
          <div data-part="content" style="min-width: 0; width: 200px">
            <a data-part="item" href="#a">A</a>
            <a data-part="item" href="#b">B</a>
          </div>
        </ruter-dropdown-menu>
      </div>`
    )
    await page.locator('[data-part="trigger"]').click()
    await settled(page)
    return rects(page)
  }
  // data-side and data-align are set from where the content ended up, a frame after it opens.
  const settled = (page) => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  const rects = (page) =>
    page.evaluate(() => {
      const menu = document.querySelector("ruter-dropdown-menu")
      const rect = (el) => el.getBoundingClientRect().toJSON()
      return {
        trigger: rect(menu.trigger),
        content: rect(menu.content),
        side: menu.dataset.side,
        align: menu.dataset.align,
        contentSide: menu.content.dataset.side,
        contentAlign: menu.content.dataset.align
      }
    })
  const centre = (r) => r.left + r.width / 2

  test("opens below, aligned to the start edge, by default", async ({ page }) => {
    const { trigger, content, side, align, contentSide, contentAlign } = await place(page, "")
    expect(content.top).toBeCloseTo(trigger.bottom + 6, 0)
    expect(content.left).toBeCloseTo(trigger.left, 0)
    expect([side, align, contentSide, contentAlign]).toEqual(["bottom", "start", "bottom", "start"])
  })

  test('side="top" align="center" opens above, centred on the trigger', async ({ page }) => {
    const { trigger, content, side, align } = await place(page, 'side="top" align="center"')
    expect(content.bottom).toBeCloseTo(trigger.top - 6, 0)
    expect(centre(content)).toBeCloseTo(centre(trigger), 0)
    expect([side, align]).toEqual(["top", "center"])
  })

  test('align="end", and the deprecated placement="end", align to the end edge', async ({ page }) => {
    for (const attrs of ['align="end"', 'placement="end"']) {
      const { trigger, content, align } = await place(page, attrs)
      expect(content.right, attrs).toBeCloseTo(trigger.right, 0)
      expect(align, attrs).toBe("end")
    }
  })

  test('side="right" and side="left" open beside the trigger', async ({ page }) => {
    let r = await place(page, 'side="right"')
    expect(r.content.left).toBeCloseTo(r.trigger.right + 6, 0)
    expect(r.content.top).toBeCloseTo(r.trigger.top, 0)
    expect([r.side, r.align]).toEqual(["right", "start"])

    r = await place(page, 'side="left" align="end"')
    expect(r.content.right).toBeCloseTo(r.trigger.left - 6, 0)
    expect(r.content.bottom).toBeCloseTo(r.trigger.bottom, 0)
    expect([r.side, r.align]).toEqual(["left", "end"])
  })

  test('side="inline-start" follows the direction', async ({ page }) => {
    let r = await place(page, 'side="inline-start"')
    expect(r.content.right).toBeCloseTo(r.trigger.left - 6, 0)
    expect(r.side).toBe("inline-start")

    r = await place(page, 'side="inline-start"', { dir: "rtl" })
    expect(r.content.left).toBeCloseTo(r.trigger.right + 6, 0)
    expect(r.side).toBe("inline-start")

    // And start / end along the bottom, in a right-to-left part of a left-to-right page
    r = await place(page, "", { dir: "rtl" })
    expect(r.content.right).toBeCloseTo(r.trigger.right, 0)
    expect([r.side, r.align]).toEqual(["bottom", "start"])
  })

  test("flips to the other side when it would overflow, and says so", async ({ page }) => {
    const height = await page.evaluate(() => innerHeight)
    const { trigger, content, side, contentSide } = await place(page, "", { y: height - 60 })
    expect(content.bottom).toBeCloseTo(trigger.top - 6, 0)
    expect([side, contentSide]).toEqual(["top", "top"])
  })

  test("follows side and align changes while open", async ({ page }) => {
    await place(page, "")
    await page.locator("ruter-dropdown-menu").evaluate((el) => {
      el.side = "top"
      el.align = "center"
    })
    const { trigger, content, side, align } = await rects(page)
    expect(content.bottom).toBeCloseTo(trigger.top - 6, 0)
    expect(centre(content)).toBeCloseTo(centre(trigger), 0)
    expect([side, align]).toEqual(["top", "center"])
  })

  test.describe("without CSS anchor positioning", () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript(() => {
        const supports = CSS.supports
        CSS.supports = (...args) => (String(args[0]).startsWith("anchor-name") ? false : supports.apply(CSS, args))
      })
    })
    // Chromium would still anchor a popover to its invoker, so turn that off too.
    const noAnchor = (page) =>
      page.addStyleTag({ content: '[data-part="content"] { position-area: none !important; position-try-fallbacks: none !important }' })

    test("places the content from the trigger with JS", async ({ page }) => {
      await place(page, 'side="top" align="center"')
      await noAnchor(page)
      await page.evaluate(() => dispatchEvent(new Event("resize")))
      const { trigger, content, side, align } = await rects(page)
      expect(content.bottom).toBeCloseTo(trigger.top - 6, 0)
      expect(centre(content)).toBeCloseTo(centre(trigger), 0)
      expect([side, align]).toEqual(["top", "center"])
    })

    test("flips when it doesn't fit", async ({ page }) => {
      const height = await page.evaluate(() => innerHeight)
      await place(page, 'align="end"', { y: height - 60 })
      await noAnchor(page)
      await page.evaluate(() => dispatchEvent(new Event("resize")))
      const { trigger, content, side, align } = await rects(page)
      expect(content.bottom).toBeCloseTo(trigger.top - 6, 0)
      expect(content.right).toBeCloseTo(trigger.right, 0)
      expect([side, align]).toEqual(["top", "end"])
    })
  })
})
