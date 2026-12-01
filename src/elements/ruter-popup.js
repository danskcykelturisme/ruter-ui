import { langFor, t } from "../taxonomy.js"

let counter = 0

const CLOSE_LABEL = { da: "Luk", en: "Close", de: "Schließen" }

// Escape typed here belongs to the field, not the popup.
const TEXT_ENTRY = "input, textarea, select, [contenteditable]:not([contenteditable=false])"

// Open popups, oldest first. Escape closes only the newest, so a popup opened
// from inside another closes before it.
const stack = []
let listening = false

function onKeydown(event) {
  const top = stack.at(-1)
  if (event.key !== "Escape" || event.defaultPrevented || !top) return
  const active = document.activeElement
  if (active?.matches?.(TEXT_ENTRY) && !top.contains(active)) return
  // A native popover (e.g. an open dropdown menu) or <dialog> takes Escape first.
  if (document.querySelector(":popover-open, dialog[open]")) return
  event.preventDefault()
  top.hide()
}

/**
 * Base class for elements that open and close over a page or a map, with a
 * title and close buttons: <ruter-panel> now, other popovers later. It does
 * the behaviour; each subclass places itself (and its theme styles it).
 * Not registered as an element of its own.
 *
 * Markup: [data-part="title"] names the popup, [data-part="close"] buttons
 * close it. Parts of a popup nested inside belong to that one.
 *
 * Attributes
 *   open        shown (reflects .open). Rendered open by the server, it is
 *               shown before (or without) JavaScript.
 *   lang        (inherited) language of the close buttons' default label
 *
 * Behaviour
 *   A non-modal dialog (role="dialog"), named by its title. A close button with
 *   no text or aria-label gets one by lang: "Luk" / "Close" / "Schließen".
 *   Escape closes the most recently opened popup, unless focus is in a text
 *   field outside it or something else handled the key first. Closing while
 *   focus is inside returns focus to where it was when the popup opened.
 *   A closed popup is inert.
 *
 * Methods: show(), hide(), toggle()
 * Events:  the subclass's static toggleEvent, detail { open }, on every change
 *          after the initial state
 *
 * Subclasses set `static toggleEvent` and may implement toggled(open, { initial }),
 * called after every change and once for the initial state.
 */
export class RuterPopup extends HTMLElement {
  static observedAttributes = ["open"]
  static toggleEvent = "ruter:popup-toggle"

  #uid = `${this.localName}-${++counter}`
  #returnFocus = null
  #connected = false

  get open() {
    return this.hasAttribute("open")
  }

  set open(value) {
    this.toggleAttribute("open", !!value)
  }

  show() {
    this.open = true
  }

  hide() {
    this.open = false
  }

  toggle() {
    this.open = !this.open
  }

  connectedCallback() {
    if (!listening) {
      document.addEventListener("keydown", onKeydown)
      listening = true
    }
    if (!this.hasAttribute("role")) this.setAttribute("role", "dialog")
    this.#label()
    this.#apply(false)
    this.#connected = true
    this.addEventListener("click", this.#onClick)
  }

  disconnectedCallback() {
    this.removeEventListener("click", this.#onClick)
    this.#unstack()
    this.#returnFocus = null
    this.#connected = false
  }

  // Parsed attributes arrive before connectedCallback: those are the initial state, not a toggle.
  attributeChangedCallback(name, oldValue, newValue) {
    if (!this.#connected || (oldValue === null) === (newValue === null)) return
    this.#apply(true)
  }

  /** This popup's own parts called `name`, leaving out those of popups nested inside. */
  parts(name) {
    return [...this.querySelectorAll(`[data-part="${name}"]`)].filter((part) => this.#owns(part))
  }

  #owns(part) {
    for (let el = part.parentElement; el; el = el.parentElement) {
      if (el instanceof RuterPopup) return el === this
    }
    return false
  }

  // Name the dialog after its title, and give unlabelled close buttons a label.
  // Runs on every open, since apps swap the content of a popup they reuse.
  #label() {
    const title = this.parts("title")[0]
    if (title && !this.hasAttribute("aria-label")) {
      title.id ||= `${this.#uid}-title`
      this.setAttribute("aria-labelledby", title.id)
    }
    for (const button of this.parts("close")) {
      if (!button.hasAttribute("aria-label") && !button.textContent.trim()) {
        button.setAttribute("aria-label", t(CLOSE_LABEL, langFor(this)))
      }
    }
  }

  #unstack() {
    const index = stack.indexOf(this)
    if (index !== -1) stack.splice(index, 1)
  }

  #apply(announce) {
    const open = this.open
    this.#unstack()
    if (open) {
      stack.push(this)
      const active = document.activeElement
      this.#returnFocus = active && active !== document.body && !this.contains(active) ? active : null
      this.#label()
    } else {
      if (this.contains(document.activeElement)) {
        const target = this.#returnFocus
        if (target?.isConnected) target.focus({ preventScroll: true })
        else document.activeElement.blur()
      }
      this.#returnFocus = null
    }
    this.inert = !open
    this.toggled?.(open, { initial: !announce })
    if (announce) {
      this.dispatchEvent(new CustomEvent(this.constructor.toggleEvent, { bubbles: true, detail: { open } }))
    }
  }

  #onClick = (event) => {
    const close = event.target.closest?.('[data-part="close"]')
    if (close && this.#owns(close)) this.hide()
  }
}
