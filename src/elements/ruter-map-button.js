import { RuterMapControl } from "./ruter-map-control.js"

// The events a panel fires after it has opened or closed
const PANEL_EVENTS = ["ruter:panel-toggle", "ruter:open-change-complete"]

/**
 * <ruter-map-button> — an app's own map button, drawn like the built-in
 * controls: for a filter or layer panel, a points-of-interest toggle and so on.
 *
 *   <ruter-map-button icon="funnel" label="Filtre" panel="filters"></ruter-map-button>
 *   …
 *   <ruter-panel id="filters">…</ruter-panel>
 *
 * A detached trigger, as Base UI's: when `panel` is the id of a panel (an
 * element with show(), hide(), toggle() and `open`, such as <ruter-panel>),
 * a click toggles it, and `expanded` follows the panel however it opens or
 * shuts (its close button, Escape, the app's show() / hide()). Several
 * buttons may name one panel; they all follow it. The click toggles the panel
 * once it has bubbled up to the window, so a `click` listener of the app's
 * can call preventDefault() to keep the panel as it is. The app may still set
 * `expanded` itself.
 *
 * Without such a panel the button does nothing by itself: listen for `click`
 * and set its `expanded` or `pressed`.
 *
 * Attributes
 *   icon      a <ruter-icon> name
 *   label     accessible name and tooltip (required)
 *   pressed   "true" | "false": a toggle button (aria-pressed)
 *   expanded  "true" | "false": a button that opens a panel (aria-expanded);
 *             set by the button itself when `panel` names a panel
 *   panel     id of the panel it opens (aria-controls)
 *   disabled
 *
 * Parts: button, icon
 * State: data-pressed while pressed="true", data-popup-open while
 *        expanded="true", data-disabled
 */
export class RuterMapButton extends RuterMapControl {
  static properties = {
    icon: { type: String },
    pressed: { type: String },
    expanded: { type: String },
    panel: { type: String },
    disabled: { type: Boolean }
  }

  connectedCallback() {
    super.connectedCallback()
    for (const type of PANEL_EVENTS) document.addEventListener(type, this.#onPanelChange)
  }

  disconnectedCallback() {
    super.disconnectedCallback()
    for (const type of PANEL_EVENTS) document.removeEventListener(type, this.#onPanelChange)
  }

  firstUpdated() {
    if (!this.label) console.warn("<ruter-map-button> needs a label")
  }

  updated(changed) {
    if (changed.has("panel")) this.#follow(this.panelElement)
  }

  // By now a panel later in the page has been parsed
  mapConnected() {
    this.#follow(this.panelElement)
  }

  // The panel `panel` names, when it is one this button can open and shut
  get panelElement() {
    const el = this.panel ? document.getElementById(this.panel) : null
    const panel = el && ["show", "hide", "toggle"].every((m) => typeof el[m] === "function") && "open" in el
    return panel ? el : null
  }

  render() {
    const state = (value) => (value === "true" ? true : value === "false" ? false : undefined)
    this.toggleAttribute("data-popup-open", this.expanded === "true")
    return this.renderButton({
      icon: this.icon,
      label: this.label || "",
      pressed: state(this.pressed),
      expanded: state(this.expanded),
      controls: this.panel,
      disabled: !!this.disabled,
      onClick: this.#onClick
    })
  }

  // Toggle the panel once the click has reached the window (the app's own
  // listeners have run), or, should a listener stop it on the way, in the next task.
  #onClick = (click) => {
    if (!this.panelElement) return
    let timer
    const done = () => {
      window.removeEventListener("click", atWindow)
      clearTimeout(timer)
      if (!click.defaultPrevented) this.panelElement?.toggle()
    }
    const atWindow = (event) => event === click && done()
    window.addEventListener("click", atWindow)
    timer = setTimeout(done)
  }

  #onPanelChange = (event) => {
    if (this.panel && event.target.id === this.panel) this.#follow(event.target)
  }

  // expanded follows the panel's open state
  #follow(panel) {
    if (!panel || !("open" in panel)) return
    const expanded = String(!!panel.open)
    if (this.getAttribute("expanded") !== expanded) this.setAttribute("expanded", expanded)
  }
}
