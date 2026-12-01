// Opens the blank fixture page (ruter.css + ruter-ui.js) and puts markup in it.
// Elements upgrade as they're inserted, so the markup behaves as on a real page.
// With { maplibre: true }, MapLibre is loaded first, as <ruter-map> needs it.
export async function mount(page, html, { maplibre = false } = {}) {
  await page.goto("/tests/e2e/fixture.html")
  await page.waitForFunction(() => customElements.get("ruter-dropdown-menu"))
  if (maplibre) {
    await page.evaluate(async () => {
      globalThis.maplibregl = await import("/node_modules/maplibre-gl/dist/maplibre-gl.mjs")
    })
  }
  await page.evaluate((markup) => {
    document.body.innerHTML = markup
  }, html)
}

// Collects the detail of every `type` event that bubbles to the document.
export async function recordEvents(page, type) {
  await page.evaluate((type) => {
    window.__events ??= {}
    window.__events[type] = []
    document.addEventListener(type, (e) => {
      const detail = {}
      for (const [key, value] of Object.entries(e.detail ?? {})) {
        detail[key] = value instanceof Element ? value.id || value.textContent.trim() : value
      }
      window.__events[type].push(detail)
    })
  }, type)
  return () => page.evaluate((type) => window.__events[type], type)
}
