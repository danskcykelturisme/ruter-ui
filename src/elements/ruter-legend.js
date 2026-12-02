import { LitElement, html, nothing } from "lit"
import { getScale, langFor, t } from "../taxonomy.js"
import { onThemeChange, scaleColors } from "../theme.js"

let counter = 0

// loop-focus is on unless it's "false"
const onUnlessFalse = {
  fromAttribute: (value) => value !== "false",
  toAttribute: (value) => (value ? null : "false")
}

/**
 * <ruter-legend> — a legend for one taxonomy scale. Renders unstyled markup:
 *
 *   <ruter-legend data-kind="step|width|category" data-orientation="vertical|horizontal">
 *     <p data-part="heading" id="…">…</p>
 *     <ul data-part="list" aria-labelledby="…" [role="group"]>
 *       <li data-part="item" data-key="lovely" data-state="on|off" [data-pressed] [data-dashed]>
 *         [<button data-part="toggle" aria-pressed tabindex [data-pressed]>]   ← only with `toggle`
 *           <span data-part="swatch" style="--ruter-swatch: …; --ruter-swatch-width: …"></span>
 *           <span data-part="label">Dejligt</span>
 *         [</button>]
 *       </li>
 *     </ul>
 *   </ruter-legend>
 *
 * Attributes
 *   scale            suitability | traffic | surface | transport
 *   heading          heading text; defaults to the scale's label. Use no-heading to hide.
 *   no-heading       boolean
 *   include-missing  also list the "unknown" entry of step scales
 *   reverse          list from the highest step down
 *   toggle           items become toggle buttons
 *   keys             space-separated keys that are "on". Absent: all are;
 *                    keys="": none is
 *   orientation      vertical | horizontal (layout; mirrored as data-orientation)
 *   loop-focus       with `toggle`, the arrow keys wrap from the last toggle to
 *                    the first and back. On by default; loop-focus="false" stops
 *                    at the ends
 *   lang             (inherited) label language
 *
 * The list is named by the heading (by `heading` or the scale's label with
 * no-heading). With `toggle` it is a role="group" with one toggle in the tab
 * order, like Base UI's ToggleGroup: the arrow keys move between toggles
 * (either axis; Left/Right follow the text direction), Home and End jump to
 * the first and last, Space and Enter press. A toggle that is on has
 * aria-pressed="true" and data-pressed, and so does its item.
 *
 * Events
 *   ruter:value-change { value, reason }   cancelable, before a toggle press
 *                    applies: value is the keys that would be on, in list
 *                    order; reason "trigger-press". preventDefault() leaves
 *                    `keys` as it is. Not fired when the app sets `keys`.
 *   ruter:legend-change { keys, hidden }   after a toggle press applied
 */
export class RuterLegend extends LitElement {
  static properties = {
    scale: { type: String },
    heading: { type: String },
    noHeading: { type: Boolean, attribute: "no-heading" },
    includeMissing: { type: Boolean, attribute: "include-missing" },
    reverse: { type: Boolean },
    toggle: { type: Boolean },
    keys: { type: String, reflect: true },
    orientation: { type: String, reflect: true },
    loopFocus: { attribute: "loop-focus", converter: onUnlessFalse }
  }

  #unsubscribeTheme
  #uid = `ruter-legend-${++counter}`
  #focusKey = null // the toggle last focused, which keeps the tab stop

  constructor() {
    super()
    this.scale = "suitability"
    this.loopFocus = true
  }

  createRenderRoot() {
    return this
  }

  connectedCallback() {
    super.connectedCallback()
    this.#unsubscribeTheme = onThemeChange(() => this.requestUpdate())
  }

  disconnectedCallback() {
    super.disconnectedCallback()
    this.#unsubscribeTheme?.()
  }

  get #entries() {
    const scale = getScale(this.scale)
    let list = [...(scale.steps || scale.items || [])]
    if (this.includeMissing && scale.missing) list.unshift(scale.missing)
    if (this.reverse) list.reverse()
    return list
  }

  // Without `keys` every item is on; keys="" means none is, so toggling the
  // last one off leaves them all off.
  get activeKeys() {
    if (this.keys == null) return this.#entries.map((e) => e.key)
    return this.keys.split(/\s+/).filter(Boolean)
  }

  willUpdate() {
    this.dataset.kind = getScale(this.scale).kind
    this.dataset.orientation = this.orientation === "horizontal" ? "horizontal" : "vertical"
  }

  #toggleKey(key) {
    const active = new Set(this.activeKeys)
    active.has(key) ? active.delete(key) : active.add(key)
    // Order follows the scale, so the attribute is stable.
    const value = this.#entries.map((e) => e.key).filter((k) => active.has(k))
    const request = new CustomEvent("ruter:value-change", {
      bubbles: true,
      cancelable: true,
      detail: { value, reason: "trigger-press" }
    })
    if (!this.dispatchEvent(request)) return
    this.keys = value.join(" ")
    const hidden = this.#entries.map((e) => e.key).filter((k) => !active.has(k))
    this.dispatchEvent(new CustomEvent("ruter:legend-change", { bubbles: true, detail: { keys: [...active], hidden } }))
  }

  // Roving focus between the toggles
  #onKeydown(event) {
    const toggles = [...this.querySelectorAll('[data-part="toggle"]')]
    const index = toggles.indexOf(event.target)
    if (index < 0 || event.altKey || event.ctrlKey || event.metaKey) return
    const rtl = getComputedStyle(this).direction === "rtl"
    const last = toggles.length - 1
    const step = (delta) => {
      const next = index + delta
      if (next >= 0 && next <= last) return next
      return this.loopFocus ? (next + toggles.length) % toggles.length : index
    }
    const target = {
      ArrowDown: () => step(1),
      ArrowUp: () => step(-1),
      ArrowRight: () => step(rtl ? -1 : 1),
      ArrowLeft: () => step(rtl ? 1 : -1),
      Home: () => 0,
      End: () => last
    }[event.key]?.()
    if (target == null) return
    event.preventDefault()
    toggles[target].focus()
  }

  #onFocusin(event) {
    const key = event.target.closest?.('[data-part="toggle"]')?.parentElement?.dataset.key
    if (key == null || key === this.#focusKey) return
    this.#focusKey = key
    this.requestUpdate()
  }

  render() {
    const scale = getScale(this.scale)
    const lang = langFor(this)
    const colors = scaleColors(this, this.scale)
    const active = new Set(this.activeKeys)
    const entries = this.#entries
    const label = this.heading || t(scale.label, lang)
    const headingId = `${this.#uid}-heading`
    const tabStop = entries.some((e) => e.key === this.#focusKey) ? this.#focusKey : entries[0]?.key

    const item = (entry) => {
      const on = active.has(entry.key)
      const style = [
        colors[entry.key] ? `--ruter-swatch: ${colors[entry.key]}` : "",
        entry.width != null ? `--ruter-swatch-width: ${entry.width}` : ""
      ].filter(Boolean).join("; ")
      const inner = html`<span data-part="swatch" style=${style}></span><span data-part="label">${t(entry.label, lang)}</span>`
      return html`
        <li
          data-part="item"
          data-key=${entry.key}
          data-state=${on ? "on" : "off"}
          ?data-pressed=${this.toggle && on}
          ?data-dashed=${!!entry.dash}
          role=${this.toggle ? "none" : nothing}
        >
          ${this.toggle
            ? html`<button
                type="button"
                data-part="toggle"
                aria-pressed=${on ? "true" : "false"}
                ?data-pressed=${on}
                tabindex=${entry.key === tabStop ? "0" : "-1"}
                @click=${() => this.#toggleKey(entry.key)}
              >${inner}</button>`
            : inner}
        </li>`
    }

    return html`
      ${this.noHeading ? nothing : html`<p data-part="heading" id=${headingId}>${label}</p>`}
      <ul
        data-part="list"
        role=${this.toggle ? "group" : nothing}
        aria-labelledby=${this.noHeading ? nothing : headingId}
        aria-label=${this.noHeading ? label : nothing}
        @keydown=${this.toggle ? this.#onKeydown : nothing}
        @focusin=${this.toggle ? this.#onFocusin : nothing}
      >${entries.map(item)}</ul>
    `
  }
}
