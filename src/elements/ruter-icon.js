/*! ruter-ui icons: copied from Lucide (https://lucide.dev), ISC License,
    Copyright (c) Lucide Icons and Contributors; icons derived from Feather,
    MIT License, Copyright (c) 2013-present Cole Bemis. Full text: icons/LICENSE */
import icons from "ruter:icons"

const SVG_OPEN =
  '<svg data-part="svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" ' +
  'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" focusable="false">'

/**
 * <ruter-icon name="search"></ruter-icon>
 *
 * One of the UI icons in dist/icons/ (copied from Lucide), drawn inline with
 * currentColor so it takes the text colour. The icons ship inside this
 * bundle, so nothing is fetched and fingerprinting asset pipelines don't
 * matter.
 *
 *   name   the icon, as in dist/icons/<name>.svg or dist/icons.json
 *   label  accessible name. Without one the icon is decorative and hidden
 *          from assistive tech, so the text next to it does the talking.
 *   size   sm | md | lg: 16, 20 or 24px. Default 1em, the text size.
 *
 * Parts: svg. Tokens: --ruter-icon-size, --ruter-icon-stroke.
 * For no-JS pages, inline dist/icons/<name>.svg on the server instead.
 */
export class RuterIcon extends HTMLElement {
  static observedAttributes = ["name", "label"]

  // Every icon name in the bundle
  static get names() {
    return Object.keys(icons)
  }

  connectedCallback() {
    this.#render()
  }

  attributeChangedCallback() {
    if (this.isConnected) this.#render()
  }

  #render() {
    const label = this.getAttribute("label")
    if (label) {
      this.setAttribute("role", "img")
      this.setAttribute("aria-label", label)
      this.removeAttribute("aria-hidden")
    } else {
      this.removeAttribute("role")
      this.removeAttribute("aria-label")
      this.setAttribute("aria-hidden", "true")
    }

    const name = this.getAttribute("name")
    const body = Object.hasOwn(icons, name) ? icons[name] : null
    if (!body) {
      if (name) console.warn(`<ruter-icon>: no icon named "${name}"`)
      this.replaceChildren()
      return
    }
    this.innerHTML = `${SVG_OPEN}${body}</svg>`
  }
}
