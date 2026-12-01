import { expect, test } from "@playwright/test"
import { mount } from "./helpers.js"

// <ruter-button-group> is CSS only: these read the layout off the theme.

const boxes = (page, selector) =>
  page.locator(selector).evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect()
      const cs = getComputedStyle(el)
      return { top: r.top, left: r.left, right: r.right, bottom: r.bottom, radius: cs.borderRadius, shadow: cs.boxShadow }
    })
  )

test("joins buttons into a bar: overlapping borders, rounded ends", async ({ page }) => {
  await mount(
    page,
    `<ruter-button-group>
       <ruter-button variant="outline"><button>A</button></ruter-button>
       <ruter-button variant="outline"><button>B</button></ruter-button>
       <ruter-button variant="outline"><button>C</button></ruter-button>
     </ruter-button-group>`
  )
  const [a, b, c] = await boxes(page, "ruter-button > button")
  expect(b.left).toBe(a.right - 1)
  expect(c.left).toBe(b.right - 1)
  expect(a.top).toBe(c.top)
  expect(a.radius).toBe("8px 0px 0px 8px")
  expect(b.radius).toBe("0px")
  expect(c.radius).toBe("0px 8px 8px 0px")
})

test("vertical stacks them; a surface group casts one shadow", async ({ page }) => {
  await mount(
    page,
    `<ruter-button-group orientation="vertical">
       <ruter-button variant="surface" square><button aria-label="a">+</button></ruter-button>
       <ruter-button variant="surface" square><button aria-label="b">-</button></ruter-button>
     </ruter-button-group>`
  )
  const [a, b] = await boxes(page, "ruter-button > button")
  expect(b.top).toBe(a.bottom - 2)
  expect(a.left).toBe(b.left)
  expect(a.radius).toBe("8px 8px 0px 0px")
  expect(b.radius).toBe("0px 0px 8px 8px")
  expect(a.shadow).toBe("none")
  expect(await page.locator("ruter-button-group").evaluate((el) => getComputedStyle(el).boxShadow)).not.toBe("none")
})

test("one line between buttons at rest; a hovered button shows all its edges, in front", async ({ page }) => {
  await mount(
    page,
    `<ruter-button-group orientation="vertical">
       <ruter-button variant="outline" square><button aria-label="a">+</button></ruter-button>
       <ruter-button variant="outline" square><button aria-label="b">-</button></ruter-button>
     </ruter-button-group>`
  )
  const [a, b] = [page.locator("ruter-button > button").first(), page.locator("ruter-button > button").last()]
  const edge = (loc) => loc.evaluate((el) => {
    const cs = getComputedStyle(el)
    return { top: cs.borderTopColor, bottom: cs.borderBottomColor, z: cs.zIndex }
  })
  // Borders are translucent: the first hides its shared edge, so the line isn't doubled
  expect((await edge(a)).bottom).toBe("rgba(0, 0, 0, 0)")
  expect((await edge(b)).top).not.toBe("rgba(0, 0, 0, 0)")

  await a.hover()
  // After the border-color transition
  await expect.poll(async () => { const e = await edge(a); return e.bottom === e.top }).toBe(true)
  expect((await edge(a)).z).toBe("1")
})
