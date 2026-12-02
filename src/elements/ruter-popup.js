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
  top.requestOpen(false, "escape-key")
}

export const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches

// The animations and transitions running in el and inside it that will end
// (an endless spinner in the content doesn't hold up a close).
function runningAnimations(el) {
  if (reducedMotion()) return []
  return el.getAnimations({ subtree: true }).filter((a) => a.effect?.getComputedTiming().endTime !== Infinity)
}

/**
 * Base class for elements that open and close over a page or a map, with a
 * title and close buttons: <ruter-panel> now, other popovers later. It does
 * the behaviour; each subclass places itself (and its theme styles it).
 * Not registered as an element of its own.
 *
 * Markup: [data-part="title"] names the popup, [data-part="description"]
 * describes it, [data-part="close"] buttons close it. Parts of a popup nested
 * inside belong to that one.
 *
 * Attributes
 *   open        shown (reflects .open). Rendered open by the server, it is
 *               shown before (or without) JavaScript.
 *   lang        (inherited) language of the close buttons' default label
 *
 * State attributes (set by the element)
 *   data-open / data-closed   exactly one, from the initial state on
 *   data-starting-style       for the first frame after it opens, so CSS
 *                             transitions run from it
 *   data-ending-style         while it closes: it stays shown (and not inert)
 *                             until its animations and transitions end
 *
 * Behaviour
 *   A non-modal dialog (role="dialog"), named by its title and described by its
 *   description. A close button with no text or aria-label gets one by lang:
 *   "Luk" / "Close" / "Schließen". Escape closes the most recently opened
 *   popup, unless focus is in a text field outside it or something else
 *   handled the key first. Opened by a method, the user or the app (not
 *   rendered open), it focuses its own [autofocus] element if it has one, and
 *   otherwise leaves focus where it is. Closing while focus is inside returns
 *   focus to where it was when the popup opened. Closing waits for the
 *   animations in it to end (at once if there are none, or with
 *   prefers-reduced-motion: reduce); then it's inert.
 *
 * Methods: show(), hide(), toggle()
 * Events
 *   ruter:open-change { open, reason }   before a change the user or a method
 *       asks for; cancelable: preventDefault() leaves the popup as it is.
 *       reason: "close-press" | "escape-key" | "imperative-action" (a method)
 *       | a subclass's own. Not fired when the app sets `open` itself.
 *   ruter:open-change-complete { open }  once the open or close animation ends
 *   the subclass's static toggleEvent { open }, on every change after the
 *       initial state, as it happens
 *
 * Subclasses set `static toggleEvent` and may implement toggled(open, { initial }),
 * called after every change and once for the initial state. A change the user
 * asks for goes through requestOpen(open, reason).
 */
export class RuterPopup extends HTMLElement {
  static observedAttributes = ["open"]
  static toggleEvent = "ruter:popup-toggle"

  #uid = `${this.localName}-${++counter}`
  #returnFocus = null
  #connected = false
  // Counts changes, so the end of an animation a later change overtook (a
  // re-open mid-close, say) does nothing.
  #change = 0

  get open() {
    return this.hasAttribute("open")
  }

  set open(value) {
    this.toggleAttribute("open", !!value)
  }

  show() {
    this.requestOpen(true, "imperative-action")
  }

  hide() {
    this.requestOpen(false, "imperative-action")
  }

  toggle() {
    this.requestOpen(!this.open, "imperative-action")
  }

  /**
   * Opens or closes for `reason`, after a cancelable ruter:open-change.
   * Returns whether it changed.
   */
  requestOpen(open, reason = "none") {
    open = !!open
    if (open === this.open) return false
    const event = new CustomEvent("ruter:open-change", { bubbles: true, cancelable: true, detail: { open, reason } })
    if (!this.dispatchEvent(event)) return false
    this.open = open
    return true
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
    // Removed mid-close: done closing.
    this.#change++
    this.removeAttribute("data-starting-style")
    if (this.hasAttribute("data-ending-style")) {
      this.removeAttribute("data-ending-style")
      this.inert = true
    }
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

  // Name the dialog after its title, describe it by its description, and give
  // unlabelled close buttons a label. Runs on every open, since apps swap the
  // content of a popup they reuse.
  #label() {
    const title = this.parts("title")[0]
    if (title && !this.hasAttribute("aria-label")) {
      title.id ||= `${this.#uid}-title`
      this.setAttribute("aria-labelledby", title.id)
    }
    const description = this.parts("description")[0]
    if (description) {
      description.id ||= `${this.#uid}-description`
      this.setAttribute("aria-describedby", description.id)
    } else if (this.getAttribute("aria-describedby") === `${this.#uid}-description`) {
      this.removeAttribute("aria-describedby")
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
    const change = ++this.#change
    this.#unstack()
    this.toggleAttribute("data-open", open)
    this.toggleAttribute("data-closed", !open)
    this.removeAttribute("data-starting-style")
    this.removeAttribute("data-ending-style")
    if (open) {
      stack.push(this)
      const active = document.activeElement
      this.#returnFocus = active && active !== document.body && !this.contains(active) ? active : null
      this.#label()
      this.inert = false
      if (announce) {
        // Styled as closed for a frame, so its transitions run from there.
        this.setAttribute("data-starting-style", "")
        void this.offsetWidth
        this.#initialFocus()
      }
    } else {
      if (this.contains(document.activeElement)) {
        const target = this.#returnFocus
        if (target?.isConnected) target.focus({ preventScroll: true })
        else document.activeElement.blur()
      }
      this.#returnFocus = null
      // Stays shown and usable while it animates out; #settle ends that.
      if (announce) this.setAttribute("data-ending-style", "")
      else this.inert = true
    }
    this.toggled?.(open, { initial: !announce })
    if (!announce) return
    this.dispatchEvent(new CustomEvent(this.constructor.toggleEvent, { bubbles: true, detail: { open } }))
    if (open) {
      requestAnimationFrame(() => {
        if (change !== this.#change) return
        this.removeAttribute("data-starting-style")
        this.#settle(change, open)
      })
    } else {
      this.#settle(change, open)
    }
  }

  // Waits for the animations under way to end (and any that take over from
  // them), then completes the change.
  #settle(change, open) {
    if (change !== this.#change) return
    const animations = runningAnimations(this)
    if (animations.length) {
      Promise.allSettled(animations.map((a) => a.finished)).then(() => this.#settle(change, open))
      return
    }
    if (!open) {
      this.inert = true
      this.removeAttribute("data-ending-style")
    }
    this.dispatchEvent(new CustomEvent("ruter:open-change-complete", { bubbles: true, detail: { open } }))
  }

  // Base UI's initialFocus: the popup's own [autofocus] element, if it has one.
  #initialFocus() {
    const target = [...this.querySelectorAll("[autofocus]")].find((el) => this.#owns(el))
    target?.focus({ preventScroll: true })
  }

  #onClick = (event) => {
    const close = event.target.closest?.('[data-part="close"]')
    if (close && this.#owns(close)) this.requestOpen(false, "close-press")
  }
}
