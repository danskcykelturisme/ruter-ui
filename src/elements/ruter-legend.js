import { LitElement, html, nothing } from "lit"
import { getScale, langFor, t } from "../taxonomy.js"
import { onThemeChange, scaleColors } from "../theme.js"

/**
 * <ruter-legend> — a legend for one taxonomy scale. Renders unstyled markup:
 *
 *   <ruter-legend data-kind="step|width|category">
 *     <p data-part="heading">…</p>
 *     <ul data-part="list">
 *       <li data-part="item" data-key="lovely" data-state="on|off" [data-dashed]>
 *         [<button data-part="toggle" aria-pressed>]   ← only with `toggle`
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
 *   orientation      vertical | horizontal (styling hook only)
 *   lang             (inherited) label language
 *
 * Events
 *   ruter:legend-change { keys, hidden }   when a toggle is pressed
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
    orientation: { type: String, reflect: true }
  }

  #unsubscribeTheme

  constructor() {
    super()
    this.scale = "suitability"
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
  }

  #toggleKey(key) {
    const active = new Set(this.activeKeys)
    active.has(key) ? active.delete(key) : active.add(key)
    // Order follows the scale, so the attribute is stable.
    this.keys = this.#entries.map((e) => e.key).filter((k) => active.has(k)).join(" ")
    const hidden = this.#entries.map((e) => e.key).filter((k) => !active.has(k))
    this.dispatchEvent(new CustomEvent("ruter:legend-change", { bubbles: true, detail: { keys: [...active], hidden } }))
  }

  render() {
    const scale = getScale(this.scale)
    const lang = langFor(this)
    const colors = scaleColors(this, this.scale)
    const active = new Set(this.activeKeys)

    const item = (entry) => {
      const on = active.has(entry.key)
      const style = [
        colors[entry.key] ? `--ruter-swatch: ${colors[entry.key]}` : "",
        entry.width != null ? `--ruter-swatch-width: ${entry.width}` : ""
      ].filter(Boolean).join("; ")
      const inner = html`<span data-part="swatch" style=${style}></span><span data-part="label">${t(entry.label, lang)}</span>`
      return html`
        <li data-part="item" data-key=${entry.key} data-state=${on ? "on" : "off"} ?data-dashed=${!!entry.dash}>
          ${this.toggle
            ? html`<button type="button" data-part="toggle" aria-pressed=${on ? "true" : "false"} @click=${() => this.#toggleKey(entry.key)}>${inner}</button>`
            : inner}
        </li>`
    }

    return html`
      ${this.noHeading ? nothing : html`<p data-part="heading">${this.heading || t(scale.label, lang)}</p>`}
      <ul data-part="list">${this.#entries.map(item)}</ul>
    `
  }
}
