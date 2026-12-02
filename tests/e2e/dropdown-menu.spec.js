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

// side and align as Base UI's Menu.Positioner; the CSS anchor positioning and the
// script fallback (for browsers without it) must place the content the same way.
test.describe("positioning", () => {
  const menu = (attributes) => `
    <div style="position: fixed; left: 400px; top: 300px">
      <ruter-dropdown-menu ${attributes}>
        <button type="button" data-part="trigger" style="width: 100px; height: 40px">Ruter</button>
        <div data-part="content">
          <a data-part="item" href="#a">A</a>
          <a data-part="item" href="#b">B</a>
        </div>
      </ruter-dropdown-menu>
    </div>
  `

  const rects = (page) =>
    page.evaluate(() => {
      const box = (el) => {
        const { left, right, top, bottom, width, height } = el.getBoundingClientRect()
        return { left, right, top, bottom, width, height }
      }
      return {
        t: box(document.querySelector("[data-part=trigger]")),
        c: box(document.querySelector("[data-part=content]"))
      }
    })

  // data-side and data-align, on the menu and on the content, once settled after opening
  const placement = (page) =>
    page.evaluate(() => {
      const menu = document.querySelector("ruter-dropdown-menu")
      const { side, align } = menu.dataset
      const same = menu.content.dataset.side === side && menu.content.dataset.align === align
      return same ? `${side} ${align}` : "menu and content differ"
    })

  // Expected content edges for each side and align, from the trigger (t) and content (c).
  const sides = {
    bottom: (t, c, gap) => ({ top: t.bottom + gap }),
    top: (t, c, gap) => ({ bottom: t.top - gap }),
    right: (t, c, gap) => ({ left: t.right + gap }),
    left: (t, c, gap) => ({ right: t.left - gap }),
    "inline-end": (t, c, gap) => ({ left: t.right + gap }),
    "inline-start": (t, c, gap) => ({ right: t.left - gap })
  }
  const aligns = {
    start: (t, c, vertical, shift) => (vertical ? { left: t.left + shift } : { top: t.top + shift }),
    center: (t, c, vertical) =>
      vertical ? { left: t.left + (t.width - c.width) / 2 } : { top: t.top + (t.height - c.height) / 2 },
    end: (t, c, vertical, shift) => (vertical ? { right: t.right - shift } : { bottom: t.bottom - shift })
  }

  for (const mode of ["anchor positioning", "script fallback"]) {
    test.describe(mode, () => {
      const fallback = mode === "script fallback"
      if (fallback) {
        // Chrome anchors a popover to its invoker by itself, so turn the theme's
        // position-area off too, or it would place the content before the script.
        test.beforeEach(async ({ page }) => {
          await page.addInitScript(() => {
            const supports = CSS.supports.bind(CSS)
            CSS.supports = (...args) => !String(args[0]).includes("anchor") && supports(...args)
            addEventListener("DOMContentLoaded", () => {
              const style = document.createElement("style")
              style.textContent = "[data-part=content] { position-area: none !important }"
              document.head.append(style)
            })
          })
        })
      }

      // Opens the menu and, for the fallback, waits for the script to place it;
      // then for it to finish growing in, so it's measured where it ends up.
      const open = async (page) => {
        await page.locator("[data-part=trigger]").click()
        const placed = () => page.locator("[data-part=content]").evaluate((el) => el.style.left !== "")
        if (fallback) await expect.poll(placed).toBe(true)
        await expect.poll(() => page.locator("[data-part=content]").evaluate((el) => el.getAnimations().length)).toBe(0)
      }

      for (const side of Object.keys(sides)) {
        for (const align of Object.keys(aligns)) {
          test(`side="${side}" align="${align}"`, async ({ page }) => {
            await mount(page, menu(`side="${side}" align="${align}"`))
            await open(page)
            const { t, c } = await rects(page)
            const vertical = side === "top" || side === "bottom"
            const expected = { ...sides[side](t, c, 6), ...aligns[align](t, c, vertical, 0) }
            for (const [edge, value] of Object.entries(expected)) expect(c[edge], edge).toBeCloseTo(value, 0)
            await expect.poll(() => placement(page)).toBe(`${side} ${align}`)
          })
        }
      }

      test("side-offset and align-offset", async ({ page }) => {
        await mount(page, menu(`side="left" align="end" side-offset="12" align-offset="8"`))
        await open(page)
        const { t, c } = await rects(page)
        expect(c.right).toBeCloseTo(t.left - 12, 0)
        expect(c.bottom).toBeCloseTo(t.bottom - 8, 0)
        await expect.poll(() => placement(page)).toBe("left end")
      })

      test('placement="end" still aligns to the end', async ({ page }) => {
        await mount(page, menu(`placement="end"`))
        await open(page)
        const { t, c } = await rects(page)
        expect(c.top).toBeCloseTo(t.bottom + 6, 0)
        expect(c.right).toBeCloseTo(t.right, 0)
        await expect.poll(() => placement(page)).toBe("bottom end")
      })

      test("flips to the other side when it would overflow, and data-side says so", async ({ page }) => {
        await mount(page, menu(`side="top" align="center"`).replace("top: 300px", "top: 8px"))
        await expect.poll(() => placement(page)).toBe("top center")
        await open(page)
        const { t, c } = await rects(page)
        expect(c.top).toBeCloseTo(t.bottom + 6, 0)
        await expect.poll(() => placement(page)).toBe("bottom center")

        // Kept once closed, as Base UI does, so nothing turns while it goes
        await page.keyboard.press("Escape")
        await expect(page.locator("ruter-dropdown-menu")).toHaveAttribute("data-state", "closed")
        expect(await placement(page)).toBe("bottom center")
      })

      test("data-side and data-align follow side and align changes while open", async ({ page }) => {
        await mount(page, menu(""))
        await open(page)
        await expect.poll(() => placement(page)).toBe("bottom start")
        await page.locator("ruter-dropdown-menu").evaluate((el) => (el.side = "right"))
        await expect.poll(() => placement(page)).toBe("right start")
      })

      test("inline-start and start follow the direction", async ({ page }) => {
        await mount(page, menu(`side="inline-start" align="start"`).replace("<div ", '<div dir="rtl" '))
        await page.evaluate(() => (document.documentElement.dir = "rtl"))
        await open(page)
        const { t, c } = await rects(page)
        expect(c.left).toBeCloseTo(t.right + 6, 0)
        expect(c.top).toBeCloseTo(t.top, 0)

        await page.keyboard.press("Escape")
        await page.locator("ruter-dropdown-menu").evaluate((el) => (el.side = "bottom"))
        await open(page)
        // The fallback re-places it once open, from where it was last time
        const endGap = async () => {
          const { t, c } = await rects(page)
          return c.right - t.right
        }
        await expect.poll(endGap).toBeCloseTo(0, 0)
      })

      test(`is placed by ${fallback ? "the script" : "CSS"}`, async ({ page }) => {
        await mount(page, menu(""))
        await open(page)
        const left = await page.locator("[data-part=content]").evaluate((el) => el.style.left)
        expect(left !== "").toBe(fallback)
      })
    })
  }

  // align is also HTML's legacy presentational attribute, which maps to text-align.
  // Where the content opens must not move the text inside it.
  for (const align of ["end", "center"]) {
    test(`align="${align}" leaves the text inside aligned to the start`, async ({ page }) => {
      await mount(
        page,
        menu(`align="${align}"`).replace('<a data-part="item" href="#a">', "<h3>Filters</h3><p>Some text</p>$&")
      )
      await page.locator("[data-part=trigger]").click()
      const textAlign = (selector) => page.locator(selector).evaluate((el) => getComputedStyle(el).textAlign)
      for (const selector of ["ruter-dropdown-menu", "[data-part=content]", "h3", "p"]) {
        expect(await textAlign(selector), selector).toBe("start")
      }
    })
  }

  test("the menu inherits text-align from where it sits", async ({ page }) => {
    await mount(page, menu(`align="end"`).replace('<div style="', '<div style="text-align: center; '))
    await page.locator("[data-part=trigger]").click()
    const textAlign = await page.locator("[data-part=content]").evaluate((el) => getComputedStyle(el).textAlign)
    expect(textAlign).toBe("center")
  })

  // A <ruter-button>'s button gives a little while pressed; the content is
  // placed against the <ruter-button> around it, so it doesn't shrink and
  // slide with it.
  test("stays put while a <ruter-button> trigger is pressed", async ({ page }) => {
    await mount(page, MENU)
    const trigger = page.locator("[data-part=trigger]")
    const content = page.locator("[data-part=content]")
    await trigger.click()
    await expect(page.locator("ruter-dropdown-menu")).toHaveAttribute("data-state", "open")
    await page.waitForTimeout(400)
    const open = await content.boundingBox()
    const released = await trigger.boundingBox()

    await trigger.hover()
    await page.mouse.down()
    await page.waitForTimeout(300)
    const pressed = await trigger.boundingBox()
    expect(pressed.width).toBeLessThan(released.width)
    expect(await content.boundingBox()).toEqual(open)
    await page.mouse.up()
  })
})

// Base UI's conventions: state attributes, the animation lifecycle, cancelable
// ruter:open-change with a reason, typeahead, per-item close, menu roles.
test.describe("state attributes", () => {
  test("data-open / data-closed, data-popup-open, the open attribute and data-side / data-align", async ({ page }) => {
    const menu = page.locator("ruter-dropdown-menu")
    const trigger = page.locator('[data-part="trigger"]')
    const content = page.locator('[data-part="content"]')

    await expect(content).toHaveAttribute("data-closed", "")
    await expect(content).not.toHaveAttribute("data-open")
    await expect(trigger).not.toHaveAttribute("data-popup-open")
    await expect(menu).not.toHaveAttribute("open")
    await expect(content).toHaveAttribute("data-side", "bottom")
    await expect(content).toHaveAttribute("data-align", "start")

    await trigger.click()
    await expect(content).toHaveAttribute("data-open", "")
    await expect(content).not.toHaveAttribute("data-closed")
    await expect(trigger).toHaveAttribute("data-popup-open", "")
    await expect(menu).toHaveAttribute("open", "")

    await page.keyboard.press("Escape")
    await expect(content).toHaveAttribute("data-closed", "")
    await expect(trigger).not.toHaveAttribute("data-popup-open")
    await expect(menu).not.toHaveAttribute("open")

    // Closed, they're the requested side and alignment (where it actually
    // opened, after a flip, is covered by the placement tests above).
    await menu.evaluate((el) => el.setAttribute("side", "top"))
    await menu.evaluate((el) => el.setAttribute("placement", "end"))
    for (const el of [menu, content]) {
      await expect(el).toHaveAttribute("data-side", "top")
      await expect(el).toHaveAttribute("data-align", "end")
    }
  })

  test("data-highlighted follows focus", async ({ page }) => {
    await page.locator('[data-part="trigger"]').focus()
    await page.keyboard.press("ArrowDown")
    const national = page.getByRole("link", { name: "National" })
    const regional = page.getByRole("link", { name: "Regional" })
    await expect(national).toHaveAttribute("data-highlighted", "")
    await page.keyboard.press("ArrowDown")
    await expect(regional).toHaveAttribute("data-highlighted", "")
    await expect(national).not.toHaveAttribute("data-highlighted")
    await page.keyboard.press("Escape")
    await expect(regional).not.toHaveAttribute("data-highlighted")
  })

  test("data-disabled on disabled items and the trigger, kept up to date", async ({ page }) => {
    const trigger = page.locator('[data-part="trigger"]')
    const item = (name) => page.locator('[data-part="item"]', { hasText: name })
    await expect(item("Disabled")).toHaveAttribute("data-disabled", "")
    await expect(item("National")).not.toHaveAttribute("data-disabled")
    await expect(trigger).not.toHaveAttribute("data-disabled")
    await trigger.evaluate((el) => el.setAttribute("aria-disabled", "true"))
    await expect(trigger).toHaveAttribute("data-disabled", "")
    await trigger.evaluate((el) => el.removeAttribute("aria-disabled"))
    await expect(trigger).not.toHaveAttribute("data-disabled")
  })
})

test.describe("animation", () => {
  test("data-starting-style for the first frame, data-ending-style while it fades out, then ruter:open-change-complete", async ({
    page
  }) => {
    const events = await recordEvents(page, "ruter:open-change-complete")
    const content = page.locator('[data-part="content"]')

    const atOpen = await page.evaluate(() => {
      const menu = document.querySelector("ruter-dropdown-menu")
      menu.show()
      return menu.content.hasAttribute("data-starting-style")
    })
    expect(atOpen).toBe(true)
    await expect(content).not.toHaveAttribute("data-starting-style")
    await expect.poll(events).toEqual([{ open: true }])
    await expect(content).toHaveCSS("opacity", "1")

    // Closing: still on screen and fading while data-ending-style is set
    const atClose = await page.evaluate(async () => {
      const menu = document.querySelector("ruter-dropdown-menu")
      menu.hide()
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const content = menu.content
      return {
        ending: content.hasAttribute("data-ending-style"),
        open: menu.open,
        display: getComputedStyle(content).display,
        animating: content.getAnimations().length > 0
      }
    })
    expect(atClose).toEqual({ ending: true, open: false, display: "grid", animating: true })
    await expect.poll(events).toEqual([{ open: true }, { open: false }])
    await expect(content).not.toHaveAttribute("data-ending-style")
    await expect(content).toBeHidden()
  })

  test("re-opening while it closes cancels the close", async ({ page }) => {
    const events = await recordEvents(page, "ruter:open-change-complete")
    await page.locator('[data-part="trigger"]').click()
    await expect.poll(events).toEqual([{ open: true }])

    await page.evaluate(async () => {
      const menu = document.querySelector("ruter-dropdown-menu")
      menu.hide()
      await new Promise((resolve) => requestAnimationFrame(resolve))
      menu.show()
    })
    const content = page.locator('[data-part="content"]')
    await expect(content).not.toHaveAttribute("data-ending-style")
    await expect(content).toHaveAttribute("data-open", "")
    await expect.poll(events).toEqual([{ open: true }, { open: true }])
    await expect(content).toHaveCSS("opacity", "1")
  })

  test("with reduced motion it fades without growing, and completes", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    const events = await recordEvents(page, "ruter:open-change-complete")
    await page.locator('[data-part="trigger"]').click()
    expect(await page.locator('[data-part="content"]').evaluate((el) => getComputedStyle(el).scale)).toBe("none")
    await expect.poll(events).toEqual([{ open: true }])
    await page.keyboard.press("Escape")
    await expect.poll(events).toEqual([{ open: true }, { open: false }])
    await expect(page.locator('[data-part="content"]')).toBeHidden()
  })
})

test.describe("ruter:open-change", () => {
  const reasons = (events) => async () => (await events()).map(({ open, reason }) => `${open}:${reason}`)

  test("says why: trigger-press, list-navigation, item-press, escape-key, focus-out, imperative-action", async ({ page }) => {
    const events = await recordEvents(page, "ruter:open-change")
    const trigger = page.locator('[data-part="trigger"]')

    await trigger.click()
    await trigger.click()
    await trigger.focus()
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("Escape")
    await trigger.click()
    await page.getByRole("link", { name: "Regional" }).click()
    await trigger.focus()
    await page.keyboard.press("ArrowUp")
    await page.keyboard.press("Tab")
    await page.evaluate(() => {
      const menu = document.querySelector("ruter-dropdown-menu")
      menu.show()
      menu.toggle()
    })

    await expect.poll(reasons(events)).toEqual([
      "true:trigger-press",
      "false:trigger-press",
      "true:list-navigation",
      "false:escape-key",
      "true:trigger-press",
      "false:item-press",
      "true:list-navigation",
      "false:focus-out",
      "true:imperative-action",
      "false:imperative-action"
    ])
  })

  test("a click outside closes it with outside-press, which can't be cancelled", async ({ page }) => {
    await page.evaluate(() => {
      window.__cancelable = []
      document.addEventListener("ruter:open-change", (e) => {
        window.__cancelable.push(`${e.detail.reason}:${e.cancelable}`)
        if (e.detail.reason !== "trigger-press") e.preventDefault()
      })
    })
    await page.locator('[data-part="trigger"]').click()
    await page.locator("#after").click()
    await expect(page.locator("ruter-dropdown-menu")).toHaveAttribute("data-state", "closed")
    expect(await page.evaluate(() => window.__cancelable)).toEqual(["trigger-press:true", "outside-press:false"])
  })

  test("preventDefault() keeps it as it is", async ({ page }) => {
    const menu = page.locator("ruter-dropdown-menu")
    const trigger = page.locator('[data-part="trigger"]')
    const toggles = await recordEvents(page, "ruter:dropdown-menu-toggle")
    const selects = await recordEvents(page, "ruter:dropdown-menu-select")
    await page.evaluate(() => {
      window.__refuse = true
      document.addEventListener("ruter:open-change", (e) => window.__refuse && e.preventDefault())
    })

    // Opening: the native trigger, arrow keys, show()
    await trigger.click()
    await trigger.press("ArrowDown")
    await menu.evaluate((el) => el.show())
    await expect(menu).toHaveAttribute("data-state", "closed")
    await expect(trigger).toBeFocused()

    await page.evaluate(() => (window.__refuse = false))
    await trigger.click()
    await expect(menu).toHaveAttribute("data-state", "open")
    await page.evaluate(() => (window.__refuse = true))

    // Closing: the trigger, Escape, an item, tabbing out, hide()
    await trigger.click()
    await page.getByRole("link", { name: "National" }).focus()
    await page.keyboard.press("Escape")
    await page.getByRole("link", { name: "Regional" }).click()
    await page.getByRole("link", { name: "Regional" }).focus()
    await page.keyboard.press("Tab")
    await menu.evaluate((el) => el.hide())
    await expect(menu).toHaveAttribute("data-state", "open")
    await expect(page.locator('[data-part="content"]')).toBeVisible()
    expect(await toggles()).toEqual([{ open: true }])
    expect(await selects()).toEqual([{ item: "Regional" }])
  })

  test("a trigger that isn't a button can be refused too", async ({ page }) => {
    await mount(
      page,
      `<ruter-dropdown-menu>
        <span data-part="trigger">Ruter</span>
        <div data-part="content"><a data-part="item" href="#a">A</a></div>
      </ruter-dropdown-menu>`
    )
    await page.evaluate(() => document.addEventListener("ruter:open-change", (e) => e.preventDefault()))
    const trigger = page.locator('[data-part="trigger"]')
    await trigger.click()
    await trigger.press("Enter")
    await expect(page.locator("ruter-dropdown-menu")).toHaveAttribute("data-state", "closed")
  })

  test("the app's own open attribute and property change it without asking", async ({ page }) => {
    const events = await recordEvents(page, "ruter:open-change")
    const menu = page.locator("ruter-dropdown-menu")
    const content = page.locator('[data-part="content"]')

    await menu.evaluate((el) => el.setAttribute("open", ""))
    await expect(content).toBeVisible()
    await expect(menu).toHaveAttribute("data-state", "open")
    await menu.evaluate((el) => el.removeAttribute("open"))
    await expect(menu).toHaveAttribute("data-state", "closed")
    await menu.evaluate((el) => (el.open = true))
    await expect(menu).toHaveAttribute("open", "")
    await expect(menu).toHaveAttribute("data-state", "open")
    await menu.evaluate((el) => (el.open = false))
    await expect(content).toBeHidden()
    expect(await events()).toEqual([])
  })

  test("open in the markup starts it open", async ({ page }) => {
    await mount(
      page,
      `<ruter-dropdown-menu open>
        <button type="button" data-part="trigger">Ruter</button>
        <div data-part="content"><a data-part="item" href="#a">A</a></div>
      </ruter-dropdown-menu>`
    )
    await expect(page.locator('[data-part="content"]')).toBeVisible()
    await expect(page.locator('[data-part="trigger"]')).toHaveAttribute("aria-expanded", "true")
  })
})

test.describe("typeahead", () => {
  test.beforeEach(async ({ page }) => {
    await mount(
      page,
      `<ruter-dropdown-menu>
        <button type="button" data-part="trigger">Frugt</button>
        <div data-part="content">
          <button type="button" data-part="item">Apple</button>
          <button type="button" data-part="item">Banana</button>
          <button type="button" data-part="item" disabled>Bilberry</button>
          <button type="button" data-part="item">Blueberry</button>
          <button type="button" data-part="item" data-label="Cherry"><span>*</span> Kirsebær</button>
        </div>
      </ruter-dropdown-menu>`
    )
    await page.locator('[data-part="trigger"]').focus()
    await page.keyboard.press("ArrowDown")
  })

  test("moves to the next item starting with what was typed", async ({ page }) => {
    const item = (name) => page.locator('[data-part="item"]', { hasText: name })
    await page.keyboard.type("bl")
    await expect(item("Blueberry")).toBeFocused()

    await page.waitForTimeout(600)
    await page.keyboard.press("b") // a new search from the next item, wrapping round
    await expect(item("Banana")).toBeFocused()
    await page.keyboard.press("b") // the same letter again: the next with it, skipping the disabled one
    await expect(item("Blueberry")).toBeFocused()

    await page.waitForTimeout(600)
    await page.keyboard.press("c") // data-label
    await expect(item("Kirsebær")).toBeFocused()

    await page.waitForTimeout(600)
    await page.keyboard.press("z") // no match: stays
    await expect(item("Kirsebær")).toBeFocused()
    await expect(page.locator("ruter-dropdown-menu")).toHaveAttribute("data-state", "open")
  })

  test("Space still presses the item when nothing is being typed", async ({ page }) => {
    const selects = await recordEvents(page, "ruter:dropdown-menu-select")
    await page.keyboard.press(" ")
    await expect.poll(selects).toEqual([{ item: "Apple" }])
  })
})

test("an item with data-close-on-click=false leaves it open", async ({ page }) => {
  await mount(
    page,
    `<ruter-dropdown-menu>
      <button type="button" data-part="trigger">Lag</button>
      <div data-part="content">
        <button type="button" data-part="item" data-close-on-click="false">Vis højdekurver</button>
        <button type="button" data-part="item">Luk</button>
      </div>
    </ruter-dropdown-menu>`
  )
  const selects = await recordEvents(page, "ruter:dropdown-menu-select")
  const menu = page.locator("ruter-dropdown-menu")
  await page.locator('[data-part="trigger"]').click()
  await page.getByRole("menuitem", { name: "Vis højdekurver" }).click()
  await expect(menu).toHaveAttribute("data-state", "open")
  await page.getByRole("menuitem", { name: "Luk" }).click()
  await expect(menu).toHaveAttribute("data-state", "closed")
  await expect.poll(selects).toEqual([{ item: "Vis højdekurver" }, { item: "Luk" }])
})

test.describe("menu or navigation", () => {
  test("links keep disclosure semantics: no menu roles", async ({ page }) => {
    await expect(page.locator('[data-part="content"]')).not.toHaveAttribute("role")
    await expect(page.locator('[data-part="item"]').first()).not.toHaveAttribute("role")
    await expect(page.locator('[data-part="trigger"]')).not.toHaveAttribute("aria-haspopup")
  })

  test("actions only make an ARIA menu, keeping roles the markup has", async ({ page }) => {
    await mount(
      page,
      `<ruter-dropdown-menu>
        <button type="button" data-part="trigger">Download</button>
        <div data-part="content">
          <button type="button" data-part="item">GPX</button>
          <div data-part="separator"></div>
          <button type="button" data-part="item" role="menuitemcheckbox" aria-checked="true">KML</button>
        </div>
      </ruter-dropdown-menu>`
    )
    const trigger = page.locator('[data-part="trigger"]')
    const content = page.locator('[data-part="content"]')
    await expect(content).toHaveAttribute("role", "menu")
    await expect(page.locator('[data-part="separator"]')).toHaveAttribute("role", "separator")
    await expect(trigger).toHaveAttribute("aria-haspopup", "menu")
    await trigger.click()
    await expect(page.getByRole("menu")).toBeVisible()
    await expect(page.getByRole("menuitem", { name: "GPX" })).toBeVisible()
    await expect(page.getByRole("menuitemcheckbox", { name: "KML" })).toBeVisible()

    // A link added later makes it navigation again
    await content.evaluate((el) => el.insertAdjacentHTML("beforeend", '<a data-part="item" href="#print">Print</a>'))
    await expect(content).not.toHaveAttribute("role")
    await expect(page.locator('[data-part="item"]').first()).not.toHaveAttribute("role")
    await expect(page.locator('[data-part="item"]').nth(1)).toHaveAttribute("role", "menuitemcheckbox")
    await expect(trigger).not.toHaveAttribute("aria-haspopup")
  })
})

test.describe("opening animation", () => {
  test("grows out of the corner by its trigger, and back into it", async ({ page }) => {
    await mount(
      page,
      `<ruter-dropdown-menu align="end" style="margin: 200px">
        <ruter-button><button data-part="trigger">Menu</button></ruter-button>
        <div data-part="content"><button data-part="item">One</button></div>
      </ruter-dropdown-menu>`
    )
    const content = page.locator('[data-part="content"]')
    const opening = await page.locator('[data-part="trigger"]').evaluate((trigger) => {
      trigger.click()
      const content = trigger.closest("ruter-dropdown-menu").querySelector('[data-part="content"]')
      const cs = getComputedStyle(content)
      return { starting: content.hasAttribute("data-starting-style"), scale: cs.scale, origin: cs.transformOrigin.split(" ")[1] }
    })
    expect(opening).toEqual({ starting: true, scale: "0.96", origin: "0px" })
    // Opened below the trigger at its end: scaled from the top right corner
    const { origin, width } = await content.evaluate((el) => ({ origin: getComputedStyle(el).transformOrigin, width: el.offsetWidth }))
    expect(origin).toBe(`${width}px 0px`)
    await expect(content).toHaveCSS("scale", "none")
  })
})
