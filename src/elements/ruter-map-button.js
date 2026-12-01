import { RuterMapControl } from "./ruter-map-control.js"

/**
 * <ruter-map-button> — an app's own map button, drawn like the built-in
 * controls: for a filter or layer panel, a points-of-interest toggle and so on.
 * It does nothing by itself; listen for `click` on it and set its state.
 *
 *   <ruter-map-button icon="funnel" label="Filtre" panel="filters" expanded="false"></ruter-map-button>
 *
 * Attributes
 *   icon      a <ruter-icon> name
 *   label     accessible name and tooltip (required)
 *   pressed   "true" | "false": a toggle button (aria-pressed)
 *   expanded  "true" | "false": a button that opens a panel (aria-expanded)
 *   panel     id of the panel it opens (aria-controls)
 *   disabled
 *
 * Parts: button, icon
 */
export class RuterMapButton extends RuterMapControl {
  static properties = {
    icon: { type: String },
    pressed: { type: String },
    expanded: { type: String },
    panel: { type: String },
    disabled: { type: Boolean }
  }

  firstUpdated() {
    if (!this.label) console.warn("<ruter-map-button> needs a label")
  }

  render() {
    const state = (value) => (value === "true" ? true : value === "false" ? false : undefined)
    return this.renderButton({
      icon: this.icon,
      label: this.label || "",
      pressed: state(this.pressed),
      expanded: state(this.expanded),
      controls: this.panel,
      disabled: !!this.disabled
    })
  }
}
