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

const attrs = (page, selector) =>
  page.locator(selector).evaluate((el) =>
    ["data-open", "data-closed", "data-panel-open", "data-disabled", "aria-disabled"].filter((a) => el.hasAttribute(a))
  )

// Cancels ruter:open-change for the items whose ids are listed
const cancelFor = (page, ...ids) =>
  page.evaluate((ids) => {
    document.addEventListener("ruter:open-change", (e) => {
      if (ids.includes(e.detail.item.id)) e.preventDefault()
    })
  }, ids)

test.describe("state attributes", () => {
  test("items carry data-open or data-closed and triggers data-panel-open", async ({ page }) => {
    await mount(page, ACCORDION())
    expect(await attrs(page, "#one")).toEqual(["data-closed"])
    expect(await attrs(page, "#one > summary")).toEqual([])

    await page.getByText("One", { exact: true }).click()
    await expect.poll(() => attrs(page, "#one")).toEqual(["data-open"])
    expect(await attrs(page, "#one > summary")).toEqual(["data-panel-open"])

    // Opening two closes one natively; both follow
    await page.getByText("Two", { exact: true }).click()
    await expect.poll(() => attrs(page, "#one")).toEqual(["data-closed"])
    expect(await attrs(page, "#one > summary")).toEqual([])
    expect(await attrs(page, "#two")).toEqual(["data-open"])

    // The app setting open itself
    await page.locator("#three").evaluate((el) => (el.open = true))
    await expect.poll(() => attrs(page, "#three")).toEqual(["data-open"])
  })

  test("an item rendered open, or added later, gets them too", async ({ page }) => {
    await mount(page, `<ruter-accordion><details data-part="item" id="a" open><summary>A</summary>…</details></ruter-accordion>`)
    expect(await attrs(page, "#a")).toEqual(["data-open"])
    await page.locator("ruter-accordion").evaluate((el, html) => el.insertAdjacentHTML("beforeend", html), item("b", "B"))
    await expect.poll(() => attrs(page, "#b")).toEqual(["data-closed"])
  })

  test("data-starting-style marks the first frame of opening, data-ending-style the closing slide", async ({ page }) => {
    await mount(page, ACCORDION())
    const watch = () =>
      page.locator("#one").evaluate((el) => {
        window.__lifecycle = new Promise((resolve) => {
          const seen = new Set()
          const observer = new MutationObserver(() => {
            for (const a of ["data-starting-style", "data-ending-style"]) if (el.hasAttribute(a)) seen.add(a)
          })
          observer.observe(el, { attributes: true })
          el.closest("ruter-accordion").addEventListener(
            "ruter:open-change-complete",
            () => {
              observer.disconnect()
              resolve({ seen: [...seen], left: ["data-starting-style", "data-ending-style"].filter((a) => el.hasAttribute(a)) })
            },
            { once: true }
          )
        })
      })
    const result = () => page.evaluate(() => window.__lifecycle)

    await watch()
    await page.getByText("One", { exact: true }).click()
    expect(await result()).toEqual({ seen: ["data-starting-style"], left: [] })
    await watch()
    await page.getByText("One", { exact: true }).click()
    expect(await result()).toEqual({ seen: ["data-ending-style"], left: [] })
  })
})

test.describe("ruter:open-change", () => {
  test("fires before a trigger press, by click and by keyboard", async ({ page }) => {
    await mount(page, ACCORDION("multiple"))
    const events = await recordEvents(page, "ruter:open-change")
    await page.getByText("One", { exact: true }).click()
    await page.locator("#two > summary").focus()
    await page.keyboard.press("Enter")
    await page.keyboard.press("Space")

    await expect.poll(events).toEqual([
      { open: true, reason: "trigger-press", item: "one" },
      { open: true, reason: "trigger-press", item: "two" },
      { open: false, reason: "trigger-press", item: "two" }
    ])
    expect(await isOpen(page, "one")).toBe(true)
    expect(await isOpen(page, "two")).toBe(false)
  })

  test("preventDefault() keeps the item as it was, for clicks and keys", async ({ page }) => {
    await mount(page, ACCORDION())
    await cancelFor(page, "one")
    const toggles = await recordEvents(page, "ruter:accordion-toggle")
    await page.getByText("One", { exact: true }).click()
    await page.locator("#one > summary").focus()
    await page.keyboard.press("Enter")
    await page.keyboard.press("Space")
    await page.waitForTimeout(50)

    expect(await isOpen(page, "one")).toBe(false)
    expect(await attrs(page, "#one")).toEqual(["data-closed"])
    expect(await toggles()).toEqual([])
  })

  test("opening an item that closes another asks for both; cancelling either cancels both", async ({ page }) => {
    await mount(page, ACCORDION())
    await page.getByText("One", { exact: true }).click()
    const events = await recordEvents(page, "ruter:open-change")
    await page.getByText("Two", { exact: true }).click()
    await expect.poll(events).toEqual([
      { open: true, reason: "trigger-press", item: "two" },
      { open: false, reason: "trigger-press", item: "one" }
    ])

    // Three may open, but two may not close, so three stays shut
    await cancelFor(page, "two")
    await page.getByText("Three", { exact: true }).click()
    await page.waitForTimeout(50)
    expect(await isOpen(page, "two")).toBe(true)
    expect(await isOpen(page, "three")).toBe(false)
  })

  test("isn't fired when the app sets open itself", async ({ page }) => {
    await mount(page, ACCORDION())
    const events = await recordEvents(page, "ruter:open-change")
    const toggles = await recordEvents(page, "ruter:accordion-toggle")
    await page.locator("#one").evaluate((el) => (el.open = true))
    await expect.poll(toggles).toEqual([{ item: "one", open: true }])
    expect(await events()).toEqual([])
  })

  test("a link to an item fires it with reason hash, and cancelling keeps the item shut", async ({ page }) => {
    await mount(page, ACCORDION())
    const events = await recordEvents(page, "ruter:open-change")
    await page.locator("#link").click()
    await expect.poll(() => isOpen(page, "three")).toBe(true)
    expect(await events()).toEqual([{ open: true, reason: "hash", item: "three" }])

    await mount(page, ACCORDION())
    await cancelFor(page, "three")
    await page.locator("#link").click()
    await expect(page.locator("#three")).toHaveAttribute("data-state", "targeted")
    expect(await isOpen(page, "three")).toBe(false)
  })

  test("ruter:open-change-complete follows once the slide has finished", async ({ page }) => {
    await mount(page, ACCORDION())
    const complete = await recordEvents(page, "ruter:open-change-complete")
    await page.evaluate(() => {
      document.addEventListener("click", () => (window.__clickedAt = performance.now()), true)
      document.addEventListener("ruter:open-change-complete", () => (window.__completeAt ??= performance.now()))
    })
    await page.getByText("One", { exact: true }).click()
    await expect.poll(complete).toEqual([{ open: true, item: "one" }])
    // The theme slides for 0.2s
    expect(await page.evaluate(() => window.__completeAt - window.__clickedAt)).toBeGreaterThanOrEqual(195)

    await page.getByText("One", { exact: true }).click()
    await expect.poll(complete).toEqual([
      { open: true, item: "one" },
      { open: false, item: "one" }
    ])
  })
})

test.describe("disabled", () => {
  test("disabled on the accordion: no item toggles by the user, and the triggers say so", async ({ page }) => {
    await mount(page, ACCORDION("disabled"))
    const events = await recordEvents(page, "ruter:open-change")
    await expect(page.locator("ruter-accordion")).toHaveAttribute("data-disabled", "")
    expect(await attrs(page, "#one")).toEqual(["data-closed", "data-disabled"])
    expect(await attrs(page, "#one > summary")).toEqual(["data-disabled", "aria-disabled"])
    await expect(page.locator("#one > summary")).toHaveAttribute("aria-disabled", "true")

    await page.getByText("One", { exact: true }).click()
    await page.locator("#two > summary").focus()
    await page.keyboard.press("Enter")
    await page.locator("#link").click()
    await page.waitForTimeout(50)
    for (const id of ["one", "two", "three"]) expect(await isOpen(page, id)).toBe(false)
    expect(await events()).toEqual([])

    // Code still opens it
    await page.locator("#one").evaluate((el) => (el.open = true))
    await expect.poll(() => attrs(page, "#one")).toEqual(["data-open", "data-disabled"])

    // Enabled again
    await page.locator("ruter-accordion").evaluate((el) => (el.disabled = false))
    expect(await attrs(page, "#two > summary")).toEqual([])
    await page.getByText("Two", { exact: true }).click()
    expect(await isOpen(page, "two")).toBe(true)
  })

  test("disabled on an item disables that item alone, and keeps an aria-disabled the app set", async ({ page }) => {
    await mount(page, `<ruter-accordion multiple>${item("one", "One")}${item("two", "Two")}</ruter-accordion>`)
    await page.locator("#one").evaluate((el) => el.setAttribute("disabled", ""))
    await expect.poll(() => attrs(page, "#one > summary")).toEqual(["data-disabled", "aria-disabled"])

    await page.getByText("One", { exact: true }).click()
    await page.getByText("Two", { exact: true }).click()
    expect(await isOpen(page, "one")).toBe(false)
    expect(await isOpen(page, "two")).toBe(true)

    await page.locator("#one").evaluate((el) => el.removeAttribute("disabled"))
    await expect.poll(() => attrs(page, "#one > summary")).toEqual([])

    // The element only removes the aria-disabled it set
    await page.locator("#two > summary").evaluate((el) => el.setAttribute("aria-disabled", "true"))
    await page.locator("ruter-accordion").evaluate((el) => (el.disabled = true))
    await page.locator("ruter-accordion").evaluate((el) => (el.disabled = false))
    await expect(page.locator("#two > summary")).toHaveAttribute("aria-disabled", "true")
  })
})

test("a heading in the trigger stays a heading inside the disclosure button", async ({ page }) => {
  await mount(
    page,
    `<ruter-accordion>
      <details data-part="item" id="h">
        <summary data-part="trigger"><h3 data-part="header">Færger</h3><span data-part="marker" aria-hidden="true"></span></summary>
        <div data-part="content">…</div>
      </details>
    </ruter-accordion>`
  )
  await expect(page.getByRole("heading", { level: 3, name: "Færger" })).toBeVisible()

  // Chromium's own tree: the summary is a disclosure (expanded state and
  // all; "DisclosureTriangleGrouped" in a named, exclusive group) named by
  // the heading, with the heading as its child
  const cdp = await page.context().newCDPSession(page)
  const { nodes } = await cdp.send("Accessibility.getFullAXTree")
  const byId = new Map(nodes.map((n) => [n.nodeId, n]))
  const disclosure = nodes.find((n) => n.role?.value?.startsWith("DisclosureTriangle"))
  expect(disclosure.name.value).toBe("Færger")
  expect(disclosure.properties.find((p) => p.name === "expanded").value.value).toBe(false)
  expect(disclosure.childIds.map((id) => byId.get(id)?.role?.value)).toContain("heading")

  // The header part looks like the trigger's own text
  const font = await page.locator("#h h3").evaluate((el) => {
    const s = getComputedStyle(el)
    return { margin: s.marginTop, size: s.fontSize, parentSize: getComputedStyle(el.parentElement).fontSize }
  })
  expect(font.margin).toBe("0px")
  expect(font.size).toBe(font.parentSize)
})
