import { expect, test } from "@playwright/test"
import { mount, recordEvents } from "./helpers.js"

// <ruter-location-search> with a stub geocoder (the tests never reach
// Photon), and the Photon adapter against a canned response.

const PLACES = [
  { id: "R1", label: "Odense", detail: "5000 Odense C, Syddanmark", lngLat: [10.39, 55.4], bbox: [10.2, 55.3, 10.5, 55.5] },
  { id: "R2", label: "Odder", detail: "8300 Odder, Midtjylland", lngLat: [10.15, 55.97] },
  { id: "R3", label: "Odsherred", detail: "Sjælland", lngLat: [11.6, 55.87] }
]

// The stub filters PLACES by prefix and records every call
async function setup(page, baseURL, attrs = 'delay="0"') {
  await page.route((url) => !url.href.startsWith(baseURL), (route) => route.abort())
  await mount(page, `<ruter-location-search ${attrs}></ruter-location-search><button id="after">After</button>`)
  await page.evaluate((places) => {
    window.__calls = []
    document.querySelector("ruter-location-search").geocoder = {
      async search(query, options) {
        window.__calls.push({ query, lang: options.lang, bbox: options.bbox, limit: options.limit })
        if (query.startsWith("fail")) throw new Error("down")
        return places.filter((p) => p.label.toLowerCase().startsWith(query.toLowerCase()))
      }
    }
  }, PLACES)
}

const input = (page) => page.locator('ruter-location-search [data-part="input"]')
const options = (page) => page.locator('ruter-location-search [data-part="option"]')
const status = (page) => page.locator('ruter-location-search [data-part="status"]')

test("a labelled combobox with a listbox, by the page's language", async ({ page, baseURL }) => {
  await setup(page, baseURL)
  const field = input(page)
  await expect(field).toHaveAttribute("role", "combobox")
  await expect(field).toHaveAttribute("aria-expanded", "false")
  await expect(field).toHaveAttribute("aria-autocomplete", "list")
  const listboxId = await field.getAttribute("aria-controls")
  await expect(page.locator(`#${listboxId}`)).toHaveAttribute("role", "listbox")
  await expect(page.getByRole("combobox", { name: "Søg efter et sted" })).toHaveCount(1)
  await expect(field).toHaveAttribute("placeholder", "Søg efter by, adresse eller sted")
  await expect(status(page)).toHaveAttribute("role", "status")
})

test("labels follow lang, and the attributes override them", async ({ page, baseURL }) => {
  await page.route((url) => !url.href.startsWith(baseURL), (route) => route.abort())
  await mount(
    page,
    `<div lang="de"><ruter-location-search></ruter-location-search></div>
     <div lang="en"><ruter-location-search label="Find a town" placeholder="Town"></ruter-location-search></div>`
  )
  await expect(page.getByRole("combobox", { name: "Ort suchen" })).toHaveAttribute("placeholder", "Stadt, Adresse oder Ort suchen")
  await expect(page.getByRole("combobox", { name: "Find a town" })).toHaveAttribute("placeholder", "Town")
})

test("typing suggests places and announces how many", async ({ page, baseURL }) => {
  await setup(page, baseURL)
  await input(page).fill("od")
  await expect(options(page)).toHaveCount(3)
  await expect(input(page)).toHaveAttribute("aria-expanded", "true")
  await expect(options(page).first()).toHaveText(/Odense\s*5000 Odense C, Syddanmark/)
  await expect(status(page)).toHaveText("3 steder fundet")
  const [call] = await page.evaluate(() => window.__calls)
  expect(call).toEqual({ query: "od", lang: "da", bbox: [8, 54.5, 15.3, 57.8], limit: 6 })
})

test("too short: no search", async ({ page, baseURL }) => {
  await setup(page, baseURL)
  await input(page).fill("o")
  await page.waitForTimeout(50)
  expect(await page.evaluate(() => window.__calls)).toEqual([])
  await expect(input(page)).toHaveAttribute("aria-expanded", "false")
})

test("arrow keys move through the suggestions and Enter picks one", async ({ page, baseURL }) => {
  await setup(page, baseURL)
  const events = await recordEvents(page, "ruter:location-select")
  await input(page).fill("od")
  await expect(options(page)).toHaveCount(3)

  await input(page).press("ArrowDown")
  await expect(input(page)).toHaveAttribute("aria-activedescendant", await options(page).nth(0).getAttribute("id"))
  await expect(options(page).nth(0)).toHaveAttribute("aria-selected", "true")
  await input(page).press("ArrowDown")
  await input(page).press("ArrowDown")
  await input(page).press("ArrowDown") // wraps to the first
  await expect(options(page).nth(0)).toHaveAttribute("aria-selected", "true")
  await input(page).press("ArrowUp") // wraps to the last
  await expect(options(page).nth(2)).toHaveAttribute("aria-selected", "true")
  await expect(options(page).nth(0)).toHaveAttribute("aria-selected", "false")

  await input(page).press("Enter")
  const [event] = await events()
  expect(event.result).toEqual(PLACES[2])
  await expect(input(page)).toHaveValue("Odsherred")
  await expect(input(page)).toHaveAttribute("aria-expanded", "false")
  await expect(input(page)).not.toHaveAttribute("aria-activedescendant")
  await expect(input(page)).toBeFocused()
})

test("a click picks a suggestion and keeps the focus in the field", async ({ page, baseURL }) => {
  await setup(page, baseURL)
  const events = await recordEvents(page, "ruter:location-select")
  await input(page).fill("od")
  await options(page).nth(1).click()
  expect((await events())[0].result.id).toBe("R2")
  await expect(input(page)).toHaveValue("Odder")
  await expect(input(page)).toBeFocused()
})

test("Escape closes the list, then clears the field", async ({ page, baseURL }) => {
  await setup(page, baseURL)
  await input(page).fill("od")
  await expect(options(page)).toHaveCount(3)
  await input(page).press("Escape")
  await expect(input(page)).toHaveAttribute("aria-expanded", "false")
  await expect(input(page)).toHaveValue("od")
  await input(page).press("Escape")
  await expect(input(page)).toHaveValue("")

  // Leaving the field closes it too
  await input(page).fill("od")
  await expect(input(page)).toHaveAttribute("aria-expanded", "true")
  await page.locator("#after").focus()
  await expect(input(page)).toHaveAttribute("aria-expanded", "false")
})

test("no places, or a failing geocoder: a message, announced", async ({ page, baseURL }) => {
  await setup(page, baseURL)
  const message = page.locator('ruter-location-search [data-part="message"]')
  await input(page).fill("zz")
  await expect(message).toHaveText("Ingen steder fundet")
  await expect(message).toBeVisible()
  await expect(status(page)).toHaveText("Ingen steder fundet")
  await expect(page.locator("ruter-location-search")).toHaveAttribute("data-state", "empty")

  await input(page).fill("fail")
  await expect(message).toHaveText("Søgningen virker ikke lige nu. Prøv igen.")
  await expect(page.locator("ruter-location-search")).toHaveAttribute("data-state", "error")
})

test("a newer search wins: older ones are aborted and their answers dropped", async ({ page, baseURL }) => {
  await setup(page, baseURL)
  await page.evaluate((places) => {
    window.__aborted = []
    document.querySelector("ruter-location-search").geocoder = {
      search(query, { signal }) {
        signal.addEventListener("abort", () => window.__aborted.push(query))
        // The first query answers last
        const delay = query === "od" ? 300 : 10
        return new Promise((resolve) => setTimeout(() => resolve(places.filter((p) => p.label.toLowerCase().startsWith(query))), delay))
      }
    }
  }, PLACES)
  await input(page).fill("od")
  await page.waitForTimeout(20)
  await input(page).fill("ods")
  await expect(options(page)).toHaveCount(1)
  await page.waitForTimeout(400)
  await expect(options(page)).toHaveCount(1)
  await expect(options(page).first()).toContainText("Odsherred")
  expect(await page.evaluate(() => window.__aborted)).toEqual(["od"])
})

test("the typing pause: one search for a burst of keys", async ({ page, baseURL }) => {
  await setup(page, baseURL, 'delay="150"')
  await input(page).pressSequentially("odense", { delay: 20 })
  await expect(options(page)).toHaveCount(1)
  expect(await page.evaluate(() => window.__calls.map((c) => c.query))).toEqual(["odense"])
})

test.describe("the Photon adapter", () => {
  const PHOTON = {
    type: "FeatureCollection",
    features: [
      {
        geometry: { type: "Point", coordinates: [10.388, 55.396] },
        properties: { osm_type: "R", osm_id: 2563530, name: "Odense", postcode: "5000", state: "Syddanmark", countrycode: "DK", extent: [10.2, 55.5, 10.5, 55.3] }
      },
      {
        geometry: { type: "Point", coordinates: [10.38, 55.39] },
        properties: { osm_type: "N", osm_id: 1, name: "Odense", countrycode: "DE", city: "Somewhere" }
      },
      {
        geometry: { type: "Point", coordinates: [10.39, 55.4] },
        properties: { osm_type: "W", osm_id: 7, street: "Vestergade", housenumber: "12", postcode: "5000", city: "Odense", countrycode: "dk" }
      }
    ]
  }

  async function photon(page, baseURL, lang) {
    const requests = []
    await page.route((url) => !url.href.startsWith(baseURL), (route) => route.abort())
    await page.route("https://photon.komoot.io/api/**", (route) => {
      requests.push(new URL(route.request().url()))
      route.fulfill({ json: PHOTON })
    })
    await mount(page, `<div lang="${lang}"><ruter-location-search delay="0" limit="5"></ruter-location-search></div>`)
    return requests
  }

  test("asks Photon within Denmark and keeps Danish results only", async ({ page, baseURL }) => {
    const requests = await photon(page, baseURL, "da")
    await input(page).fill("odense")
    await expect(options(page)).toHaveCount(2)
    const url = requests[0]
    expect(url.searchParams.get("q")).toBe("odense")
    expect(url.searchParams.get("bbox")).toBe("8,54.5,15.3,57.8")
    expect(Number(url.searchParams.get("limit"))).toBeGreaterThanOrEqual(5)
    expect(url.searchParams.has("lang")).toBe(false) // Photon has no Danish

    const results = await page.evaluate(() => document.querySelector("ruter-location-search").results)
    expect(results).toEqual([
      { id: "R2563530", label: "Odense", detail: "5000, Syddanmark", lngLat: [10.388, 55.396], bbox: [10.2, 55.3, 10.5, 55.5] },
      { id: "W7", label: "Vestergade 12", detail: "5000 Odense", lngLat: [10.39, 55.4] }
    ])
  })

  test("asks in English or German when the page is", async ({ page, baseURL }) => {
    const requests = await photon(page, baseURL, "de")
    await input(page).fill("odense")
    await expect(options(page)).toHaveCount(2)
    expect(requests[0].searchParams.get("lang")).toBe("de")
  })
})
