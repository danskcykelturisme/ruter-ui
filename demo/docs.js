// The docs site's shell: theme switch, header, sidebar, "On this page" rail,
// code under every preview, and an event log. Loaded as a classic script in
// <head>, so the saved theme applies before first paint; it imports MapLibre
// (only on pages with a map) and ruter-ui itself once the shell is built.
;(() => {
  const demo = new URL(".", document.currentScript.src)
  const root = new URL("../", demo)

  const nav = [
    {
      title: "Getting started",
      items: [
        { name: "Introduction", href: "index.html" },
        { name: "Theming", href: "theming.html" }
      ]
    },
    {
      title: "Components",
      items: [
        { name: "Accordion", href: "components/accordion.html", text: "Native <details> with one-at-a-time and open-on-link." },
        { name: "Dropdown Menu", href: "components/dropdown-menu.html", text: "A button that opens a popover of links or actions." },
        { name: "Legend", href: "components/legend.html", text: "A taxonomy scale as a legend, or as a filter." },
        { name: "Map", href: "components/map.html", text: "MapLibre with the shared basemap and controls." },
        { name: "Pills", href: "components/pills.html", text: "Section links or filter chips. CSS only." },
        { name: "Route Line", href: "components/route-line.html", text: "One or more routes drawn on a map." },
        { name: "Select", href: "components/select.html", text: "A native select in the ruter style. CSS only." },
        { name: "Taxonomy Layer", href: "components/taxonomy-layer.html", text: "The road taxonomy, by cycling or hiking suitability." },
        { name: "Toggle Group", href: "components/toggle-group.html", text: "One or more pressed options in a track. CSS only." }
      ]
    }
  ]

  const EVENTS = [
    "ruter:map-ready",
    "ruter:feature-click",
    "ruter:legend-change",
    "ruter:accordion-toggle",
    "ruter:dropdown-menu-toggle",
    "ruter:dropdown-menu-select"
  ]

  // Theme: carried between pages
  const THEME_KEY = "ruter-demo-theme"
  const applyTheme = (value) => {
    document.documentElement.classList.toggle("theme-lab", value === "theme-lab")
    localStorage.setItem(THEME_KEY, value)
  }
  applyTheme(localStorage.getItem(THEME_KEY) ?? "")

  const el = (html) => {
    const template = document.createElement("template")
    template.innerHTML = html.trim()
    return template.content.firstElementChild
  }
  const escape = (text) => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c])
  const here = new URL(location.pathname, location.origin).href.replace(/\/$/, "/index.html")

  function renderHeader(main) {
    const header = el(`
      <header class="docs-header">
        <a class="docs-logo" href="${new URL("index.html", demo)}"><span>ruter</span>-ui</a>
        <span class="docs-spacer"></span>
        <label class="docs-field">Theme
          <ruter-select size="sm">
            <select>
              <option value="">Ruter base theme</option>
              <option value="theme-lab">Ruter + lab extension</option>
            </select>
          </ruter-select>
        </label>
      </header>`)
    const select = header.querySelector("select")
    select.value = localStorage.getItem(THEME_KEY) ?? ""
    select.addEventListener("change", () => applyTheme(select.value))
    main.before(header)
  }

  function renderSidebar(main) {
    const sidebar = el(`<nav class="docs-sidebar" aria-label="Docs"></nav>`)
    for (const group of nav) {
      sidebar.append(el(`<h2>${group.title}</h2>`))
      const list = el(`<ul></ul>`)
      for (const item of group.items) {
        const href = new URL(item.href, demo).href
        const current = href === here ? ' aria-current="page"' : ""
        list.append(el(`<li><a href="${href}"${current}>${item.name}</a></li>`))
      }
      sidebar.append(list)
    }
    main.before(sidebar)
  }

  // <div data-docs-index> on the introduction lists the components as cards
  function renderIndex() {
    for (const target of document.querySelectorAll("[data-docs-index]")) {
      for (const item of nav.find((g) => g.title === "Components").items) {
        target.append(
          el(`<a class="docs-card" href="${new URL(item.href, demo)}"><strong>${item.name}</strong><span>${escape(item.text)}</span></a>`)
        )
      }
    }
  }

  // Every .preview gets its markup below it, captured before the components upgrade
  function renderCode() {
    for (const preview of document.querySelectorAll(".preview")) {
      const lines = preview.innerHTML.replace(/^\s*\n|\s+$/g, "").split("\n")
      const indent = Math.min(...lines.filter((l) => l.trim()).map((l) => l.match(/^ */)[0].length))
      const code = lines.map((l) => l.slice(indent)).join("\n")
      preview.after(el(`<details class="docs-code"><summary>Code</summary><pre><code>${escape(code)}</code></pre></details>`))
    }
  }

  function renderRail(main) {
    const rail = el(`<aside class="docs-rail"></aside>`)
    const headings = [...main.querySelectorAll("h2[id]")]
    if (headings.length) {
      rail.append(el(`<h2>On this page</h2>`))
      const list = el(`<ul></ul>`)
      for (const h of headings) list.append(el(`<li><a href="#${h.id}">${h.textContent}</a></li>`))
      rail.append(list)
    }
    if (main.hasAttribute("data-events")) {
      rail.append(el(`<h2>Events</h2>`))
      const log = el(`<pre class="docs-log">Use a component.</pre>`)
      rail.append(log)
      const lines = []
      const show = (value) => {
        if (value instanceof Element) return value.id ? `#${value.id}` : `<${value.localName}> ${value.textContent.trim().slice(0, 40)}`
        if (Array.isArray(value)) return `[${value.join(", ")}]`
        if (value && typeof value === "object") return value.lng !== undefined ? `${value.lng.toFixed(4)}, ${value.lat.toFixed(4)}` : "{…}"
        return String(value)
      }
      for (const type of EVENTS) {
        document.addEventListener(type, (e) => {
          const detail = Object.entries(e.detail ?? {})
            .filter(([key]) => key !== "map" && key !== "feature")
            .map(([key, value]) => `  ${key}: ${key === "properties" ? JSON.stringify(value) : show(value)}`)
          lines.unshift([type, ...detail].join("\n"))
          log.textContent = lines.slice(0, 6).join("\n")
        })
      }
    }
    main.after(rail)
  }

  // Demo-only behaviour an app would own: flip aria-pressed in toggle groups,
  // and keep the Django-style language forms from navigating.
  function wireDemo() {
    document.addEventListener("click", (e) => {
      const button = e.target.closest("ruter-toggle-group button[aria-pressed]")
      if (!button || button.form) return
      const group = button.closest("ruter-toggle-group")
      for (const b of group.querySelectorAll("button[aria-pressed]")) b.setAttribute("aria-pressed", String(b === button))
    })
    document.addEventListener("submit", (e) => {
      const group = e.target.closest("ruter-toggle-group")
      if (!group) return
      e.preventDefault()
      for (const b of group.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b === e.submitter))
    })
  }

  document.addEventListener("DOMContentLoaded", async () => {
    const main = document.querySelector("main")
    renderCode()
    renderHeader(main)
    renderSidebar(main)
    renderRail(main)
    renderIndex()
    wireDemo()
    if (document.querySelector("ruter-map")) {
      globalThis.maplibregl = await import(new URL("node_modules/maplibre-gl/dist/maplibre-gl.mjs", root))
    }
    await import(new URL("dist/ruter-ui.js", root))
  })
})()
