import { langFor, t } from "../taxonomy.js"

let counter = 0

const LABELS = {
  label: { da: "Søg efter et sted", en: "Search for a place", de: "Ort suchen" },
  placeholder: {
    da: "Søg efter by, adresse eller sted",
    en: "Search for a town, address or place",
    de: "Stadt, Adresse oder Ort suchen"
  },
  searching: { da: "Søger …", en: "Searching …", de: "Suche …" },
  none: { da: "Ingen steder fundet", en: "No places found", de: "Keine Orte gefunden" },
  one: { da: "1 sted fundet", en: "1 place found", de: "1 Ort gefunden" },
  many: { da: "{n} steder fundet", en: "{n} places found", de: "{n} Orte gefunden" },
  error: {
    da: "Søgningen virker ikke lige nu. Prøv igen.",
    en: "Search isn't working right now. Try again.",
    de: "Die Suche funktioniert gerade nicht. Bitte erneut versuchen."
  }
}

// Photon speaks these; anything else (Danish) gets its default, local names
const PHOTON_LANGS = new Set(["en", "de", "fr"])

/**
 * A geocoder adapter for Photon (https://photon.komoot.io), OpenStreetMap's
 * search-as-you-type geocoder. The default of <ruter-location-search>.
 *
 *   photonGeocoder({ endpoint, countryCode })
 *     endpoint     default "https://photon.komoot.io/api/"
 *     countryCode  keep only results in this country      default "DK"
 *                  (null keeps all)
 */
export function photonGeocoder({ endpoint = "https://photon.komoot.io/api/", countryCode = "DK" } = {}) {
  return {
    async search(query, { lang, signal, bbox, limit = 6 } = {}) {
      const url = new URL(endpoint, document.baseURI)
      url.searchParams.set("q", query)
      // Some results fall outside the country and are dropped: ask for a few more
      url.searchParams.set("limit", String(limit + (countryCode ? 4 : 0)))
      if (bbox) url.searchParams.set("bbox", bbox.join(","))
      if (PHOTON_LANGS.has(lang)) url.searchParams.set("lang", lang)
      const response = await fetch(url, { signal })
      if (!response.ok) throw new Error(`Photon: HTTP ${response.status}`)
      const { features = [] } = await response.json()
      const seen = new Set()
      const results = []
      for (const feature of features) {
        const p = feature.properties ?? {}
        if (countryCode && String(p.countrycode || "").toUpperCase() !== countryCode.toUpperCase()) continue
        const result = photonResult(feature)
        const key = `${result.label}|${result.detail}`
        if (!result.label || seen.has(key)) continue
        seen.add(key)
        results.push(result)
        if (results.length >= limit) break
      }
      return results
    }
  }
}

function photonResult(feature) {
  const p = feature.properties ?? {}
  const street = [p.street, p.housenumber].filter(Boolean).join(" ")
  const label = p.name || street || p.city || ""
  const town = [p.postcode, p.city || p.district || p.county].filter(Boolean).join(" ")
  const detail = [p.name && street !== label ? street : "", town, p.state]
    .filter((part, i, all) => part && part !== label && all.indexOf(part) === i)
    .join(", ")
  const [w, n, e, s] = p.extent ?? []
  return {
    id: `${p.osm_type ?? ""}${p.osm_id ?? ""}` || label,
    label,
    detail,
    lngLat: feature.geometry?.coordinates?.slice(0, 2),
    ...(p.extent ? { bbox: [w, s, e, n] } : {})
  }
}

/**
 * <ruter-location-search> — a search field for places, with suggestions as
 * the rider types (WAI-ARIA 1.2 combobox with a listbox popup). It knows no
 * map: the app moves the map on ruter:location-select.
 *
 *   <ruter-location-search></ruter-location-search>
 *
 * The element adds its parts; a server may render the label and input
 * itself (with those data-part names) and the element uses them.
 *
 * Attributes
 *   label        the field's label (visually hidden by the theme)   default by lang
 *   placeholder  the input's placeholder                            default by lang
 *   endpoint     Photon's URL                    default "https://photon.komoot.io/api/"
 *   bbox         "west,south,east,north": search only in it        default Denmark
 *                "8.0,54.5,15.3,57.8" (results outside Denmark are dropped too)
 *   limit        most suggestions                                   default 6
 *   min-length   characters before searching                       default 2
 *   delay        ms of typing pause before searching                default 250
 *   size         sm | md | lg: the field's height, as other controls
 *   lang         (inherited) da | en | de: labels and Photon's language
 *
 * Properties / methods
 *   .geocoder   the provider: { search(query, { lang, signal, bbox, limit }) }
 *               resolving to [{ id, label, detail, lngLat: [lng, lat], bbox?: [w, s, e, n] }].
 *               Default photonGeocoder({ endpoint }). Set it to swap provider.
 *   .value      the text in the field
 *   .results    the current suggestions
 *   .clear()    empty the field and close the list
 *
 * Parts: label, field, icon, input, listbox, option, option-label,
 *   option-detail, message (no results / error, shown under the field),
 *   status (polite live region, visually hidden)
 * State: data-state="idle|loading|open|empty|error" on the root; the active
 *   option has aria-selected="true" and data-highlighted.
 *
 * Keyboard (on the input): ArrowDown / ArrowUp open the list and move
 * through it (wrapping), Alt+ArrowDown opens it, Enter picks the active
 * suggestion, Escape closes the list, then clears the field. Home and End
 * stay with the text. Stale searches are aborted; the status announces the
 * number of places found, none, or an error.
 *
 * Events
 *   ruter:location-select  { result }  a suggestion was picked
 */
export class RuterLocationSearch extends HTMLElement {
  static observedAttributes = ["label", "placeholder", "endpoint"]

  #uid = `ruter-location-search-${++counter}`
  #geocoder = null
  #results = []
  #active = -1
  #controller = null
  #timer = 0
  #query = ""
  #built = false

  connectedCallback() {
    if (!this.#built) this.#build()
    this.#labels()
  }

  disconnectedCallback() {
    clearTimeout(this.#timer)
    this.#controller?.abort()
  }

  attributeChangedCallback(name) {
    if (!this.#built) return
    if (name === "endpoint") this.#geocoder = this.#ownGeocoder ? null : this.#geocoder
    this.#labels()
  }

  #ownGeocoder = true

  get geocoder() {
    this.#geocoder ??= photonGeocoder({ endpoint: this.getAttribute("endpoint") || undefined })
    return this.#geocoder
  }

  set geocoder(geocoder) {
    this.#ownGeocoder = !geocoder
    this.#geocoder = geocoder || null
  }

  get value() {
    return this.#part("input")?.value ?? ""
  }

  set value(value) {
    if (this.#part("input")) this.#part("input").value = value ?? ""
  }

  get results() {
    return [...this.#results]
  }

  clear() {
    this.value = ""
    this.#cancel()
    this.#results = []
    this.#render()
    this.#setState("idle")
  }

  #part(name) {
    return this.querySelector(`[data-part="${name}"]`)
  }

  #make(tag, part, attrs = {}) {
    const el = document.createElement(tag)
    el.dataset.part = part
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value)
    return el
  }

  #build() {
    this.#built = true
    let input = this.#part("input")
    let label = this.#part("label")
    if (!label) {
      label = this.#make("label", "label")
      label.dataset.generated = ""
      this.prepend(label)
    }
    if (!input) {
      const field = this.#make("div", "field")
      const icon = this.#make("ruter-icon", "icon", { name: "search", "aria-hidden": "true" })
      input = this.#make("input", "input", { type: "search" })
      field.append(icon, input)
      label.after(field)
    }
    input.id ||= `${this.#uid}-input`
    label.id ||= `${this.#uid}-label`
    if (label.localName === "label") label.htmlFor = input.id
    const listbox = this.#make("ul", "listbox", { id: `${this.#uid}-listbox`, role: "listbox", "aria-labelledby": label.id })
    listbox.hidden = true
    const message = this.#make("div", "message")
    message.hidden = true
    const status = this.#make("div", "status", { role: "status", "aria-live": "polite", "aria-atomic": "true" })
    this.append(listbox, message, status)

    Object.entries({
      role: "combobox",
      "aria-autocomplete": "list",
      "aria-expanded": "false",
      "aria-controls": listbox.id,
      autocomplete: "off",
      autocapitalize: "off",
      spellcheck: "false",
      enterkeyhint: "search"
    }).forEach(([key, value]) => input.setAttribute(key, value))

    input.addEventListener("input", () => this.#onInput())
    input.addEventListener("keydown", (e) => this.#onKeyDown(e))
    input.addEventListener("focus", () => {
      if (this.#results.length) this.#open(true)
    })
    this.addEventListener("focusout", (e) => {
      if (!this.contains(e.relatedTarget)) this.#open(false)
    })
    // Keep the focus in the input while an option is clicked
    listbox.addEventListener("pointerdown", (e) => e.preventDefault())
    listbox.addEventListener("click", (e) => {
      const option = e.target.closest('[data-part="option"]')
      if (option) this.#pick(Number(option.dataset.index))
    })
    this.#setState("idle")
  }

  #labels() {
    const lang = langFor(this)
    const label = this.#part("label")
    const input = this.#part("input")
    // A label the server rendered keeps its text
    if (label && label.dataset.generated != null) label.textContent = this.getAttribute("label") || t(LABELS.label, lang)
    if (input && (!input.hasAttribute("placeholder") || input.dataset.generatedPlaceholder != null)) {
      input.placeholder = this.getAttribute("placeholder") || t(LABELS.placeholder, lang)
      input.dataset.generatedPlaceholder = ""
    }
  }

  get #limit() {
    const n = parseInt(this.getAttribute("limit"), 10)
    return Number.isFinite(n) && n > 0 ? n : 6
  }

  get #minLength() {
    const n = parseInt(this.getAttribute("min-length"), 10)
    return Number.isFinite(n) && n >= 0 ? n : 2
  }

  get #delay() {
    const n = parseInt(this.getAttribute("delay"), 10)
    return Number.isFinite(n) && n >= 0 ? n : 250
  }

  get #bbox() {
    const parts = (this.getAttribute("bbox") || "8.0,54.5,15.3,57.8").split(",").map(Number)
    return parts.length === 4 && parts.every(Number.isFinite) ? parts : null
  }

  #onInput() {
    const query = this.value.trim()
    this.#cancel()
    if (query.length < this.#minLength) {
      this.#results = []
      this.#query = ""
      this.#render()
      this.#setState("idle")
      this.#announce("")
      return
    }
    this.#timer = setTimeout(() => this.#search(query), this.#delay)
  }

  #cancel() {
    clearTimeout(this.#timer)
    this.#controller?.abort()
    this.#controller = null
  }

  async #search(query) {
    const controller = new AbortController()
    this.#controller = controller
    const lang = langFor(this)
    this.#setState("loading")
    this.#announce(t(LABELS.searching, lang))
    let results
    try {
      results = await this.geocoder.search(query, { lang, signal: controller.signal, bbox: this.#bbox, limit: this.#limit })
    } catch (error) {
      if (controller.signal.aborted || error?.name === "AbortError") return
      this.#results = []
      this.#query = query
      this.#render()
      this.#showMessage(t(LABELS.error, lang))
      this.#setState("error")
      this.#announce(t(LABELS.error, lang))
      return
    }
    if (controller.signal.aborted || this.#controller !== controller) return
    this.#controller = null
    this.#query = query
    this.#results = (results || []).slice(0, this.#limit)
    this.#active = -1
    this.#render()
    const n = this.#results.length
    if (n) {
      this.#showMessage(null)
      this.#open(true)
      this.#setState("open")
      this.#announce(n === 1 ? t(LABELS.one, lang) : t(LABELS.many, lang).replace("{n}", n))
    } else {
      this.#showMessage(t(LABELS.none, lang))
      this.#setState("empty")
      this.#announce(t(LABELS.none, lang))
    }
  }

  #render() {
    const listbox = this.#part("listbox")
    listbox.replaceChildren(
      ...this.#results.map((result, index) => {
        const option = this.#make("li", "option", { id: `${this.#uid}-option-${index}`, role: "option", "aria-selected": "false" })
        option.dataset.index = index
        const label = this.#make("span", "option-label")
        label.textContent = result.label
        option.append(label)
        if (result.detail) {
          const detail = this.#make("span", "option-detail")
          detail.textContent = result.detail
          option.append(detail)
        }
        return option
      })
    )
    if (!this.#results.length) this.#open(false)
    this.#highlight(-1)
  }

  #showMessage(text) {
    const message = this.#part("message")
    message.textContent = text ?? ""
    message.hidden = !text
  }

  #announce(text) {
    this.#part("status").textContent = text
  }

  #setState(state) {
    this.dataset.state = state
  }

  #isOpen() {
    return !this.#part("listbox").hidden
  }

  #open(open) {
    const listbox = this.#part("listbox")
    const show = open && this.#results.length > 0
    listbox.hidden = !show
    this.#part("input").setAttribute("aria-expanded", String(show))
    if (!show) {
      this.#highlight(-1)
      if (this.dataset.state === "open") this.#setState("idle")
      if (!open) this.#showMessage(null)
    } else {
      this.#setState("open")
    }
  }

  #highlight(index) {
    this.#active = index
    const input = this.#part("input")
    const options = this.querySelectorAll('[data-part="option"]')
    options.forEach((option, i) => {
      const on = i === index
      option.setAttribute("aria-selected", String(on))
      option.toggleAttribute("data-highlighted", on)
      if (on) option.scrollIntoView?.({ block: "nearest" })
    })
    if (index >= 0) input.setAttribute("aria-activedescendant", options[index].id)
    else input.removeAttribute("aria-activedescendant")
  }

  #onKeyDown(e) {
    const n = this.#results.length
    switch (e.key) {
      case "ArrowDown":
        if (!n) return
        e.preventDefault()
        if (!this.#isOpen()) {
          this.#open(true)
          if (!e.altKey) this.#highlight(0)
        } else if (!e.altKey) {
          this.#highlight((this.#active + 1) % n)
        }
        break
      case "ArrowUp":
        if (!n) return
        e.preventDefault()
        if (!this.#isOpen()) this.#open(true)
        this.#highlight(this.#active <= 0 ? n - 1 : this.#active - 1)
        break
      case "Enter":
        if (this.#isOpen() && this.#active >= 0) {
          e.preventDefault()
          this.#pick(this.#active)
        }
        break
      case "Escape":
        if (this.#isOpen() || !this.#part("message").hidden) {
          e.preventDefault()
          this.#open(false)
          this.#showMessage(null)
        } else if (this.value) {
          e.preventDefault()
          this.clear()
        }
        break
    }
  }

  #pick(index) {
    const result = this.#results[index]
    if (!result) return
    this.value = result.label
    this.#open(false)
    this.#setState("idle")
    this.dispatchEvent(new CustomEvent("ruter:location-select", { bubbles: true, composed: true, detail: { result } }))
  }
}
