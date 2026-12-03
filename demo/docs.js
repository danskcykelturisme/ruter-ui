// The docs site's shell: header, sidebar, "On this page" rail, code under
// every preview, and an event log. It imports MapLibre (only on pages with a
// map) and ruter-ui itself once the shell is built, so the code it shows is
// the markup as written.
;(() => {
  const demo = new URL(".", document.currentScript.src)
  const root = new URL("../", demo)

  const nav = [
    {
      title: "Getting started",
      items: [
        { name: "Introduction", href: "index.html" },
        { name: "Theming", href: "theming.html" },
        { name: "Symbols", href: "symbols.html" }
      ]
    },
    {
      title: "Components",
      items: [
        { name: "Accordion", href: "components/accordion.html", text: "Native <details> with one-at-a-time and open-on-link." },
        { name: "Badge", href: "components/badge.html", text: "A small label with an optional icon. CSS only." },
        { name: "Button", href: "components/button.html", text: "A native button or link in the ruter style. CSS only." },
        { name: "Button Group", href: "components/button-group.html", text: "Buttons joined into one bar or column. CSS only." },
        { name: "Card", href: "components/card.html", text: "A surface for a route, a host or a form. CSS only." },
        { name: "Dropdown Menu", href: "components/dropdown-menu.html", text: "Any trigger, opening a popover of links or actions." },
        { name: "Icon", href: "components/icon.html", text: "The shared UI icons, inline in the text colour." },
        { name: "Location Search", href: "components/location-search.html", text: "Search for a place as you type, with a swappable geocoder." },
        { name: "Pills", href: "components/pills.html", text: "Section links or filter chips. CSS only." },
        { name: "Select", href: "components/select.html", text: "A native select in the ruter style. CSS only." },
        { name: "Toggle Group", href: "components/toggle-group.html", text: "One or more pressed options in a track. Works without JavaScript; presses its buttons with it." }
      ]
    },
    {
      title: "Map",
      items: [
        { name: "Map", href: "components/map.html", text: "MapLibre with the shared basemap and our own controls." },
        { name: "Legend", href: "components/legend.html", text: "A taxonomy scale as a legend, or as a filter." },
        { name: "Node Network Layer", href: "components/node-network-layer.html", text: "A cycle node network: routes and numbered nodes to click." },
        { name: "Panel", href: "components/panel.html", text: "A panel over the map for what was clicked." },
        { name: "Route Line", href: "components/route-line.html", text: "One or more routes drawn on a map." },
        { name: "Taxonomy Layer", href: "components/taxonomy-layer.html", text: "The road taxonomy, by cycling or hiking suitability." }
      ]
    }
  ]

  const EVENTS = [
    "ruter:map-ready",
    "ruter:map-lock-change",
    "ruter:map-fullscreen-change",
    "ruter:geolocate",
    "ruter:geolocate-error",
    "ruter:feature-click",
    "ruter:feature-select",
    "ruter:legend-change",
    "ruter:accordion-toggle",
    "ruter:dropdown-menu-toggle",
    "ruter:dropdown-menu-select",
    "ruter:panel-toggle",
    "ruter:open-change",
    "ruter:open-change-complete",
    "ruter:value-change",
    "ruter:pressed-change",
    "ruter:nodes-in-view-change",
    "ruter:location-select"
  ]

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
      </header>`)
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

  // <div data-docs-index="Components"> on the introduction lists a nav group as cards
  function renderIndex() {
    for (const target of document.querySelectorAll("[data-docs-index]")) {
      for (const item of nav.find((g) => g.title === target.dataset.docsIndex).items) {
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
        if (Array.isArray(value)) return value.some((v) => v && typeof v === "object") ? `${value.length} items` : `[${value.join(", ")}]`
        if (value && typeof value === "object" && value.label !== undefined) return value.label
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

  // Demo-only behaviour an app would own: keep the language-switch forms from
  // navigating, and press the option that was submitted. (<ruter-toggle-group>
  // presses buttons outside forms itself.)
  function wireDemo() {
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
