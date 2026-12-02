let counter = 0

const DETAILS_CONTENT = typeof CSS !== "undefined" && CSS.supports?.("selector(::details-content)")

// The longest transition (duration + delay, ms) declared on an item's
// ::details-content. Chromium runs those transitions but exposes them
// neither to getAnimations() nor as transition events, so this is the only
// way to know when the slide ends.
function detailsContentTime(item) {
  if (!DETAILS_CONTENT) return 0
  const style = getComputedStyle(item, "::details-content")
  const ms = (list) => list.split(",").map((v) => (parseFloat(v) || 0) * (v.trim().endsWith("ms") ? 1 : 1000))
  const durations = ms(style.transitionDuration)
  const delays = ms(style.transitionDelay)
  return Math.max(0, ...durations.map((d, i) => d + delays[i % delays.length]))
}

/**
 * <ruter-accordion> — a group of native <details>. Works without JavaScript;
 * the element adds one-open-at-a-time, opening the entry a link points to,
 * state attributes, cancelable open events and disabling.
 *
 *   <ruter-accordion [multiple] [disabled]>
 *     <details data-part="item" id="tip-faerger" [disabled]>
 *       <summary data-part="trigger">
 *         <h3 data-part="header">Kan jeg tage cyklen med på de danske færger?</h3>
 *         <span data-part="marker" aria-hidden="true"></span>
 *       </summary>
 *       <div data-part="content">…</div>
 *     </details>
 *   </ruter-accordion>
 *
 * The `header` heading is optional (plain text in the summary works too).
 * The HTML spec allows a heading in <summary>, and Chromium keeps it in the
 * accessibility tree as a heading inside the disclosure button, so screen
 * reader users can jump between entries by heading. Don't put role="heading"
 * on the <summary> itself: that replaces its button role and expanded state.
 *
 * Attributes
 *   multiple    items open and close independently. Without it only one
 *               item is open at a time (native <details name>, set once
 *               the element is defined; without JavaScript items are
 *               always independent)
 *   disabled    no item can be opened or closed by the user (trigger
 *               presses, links to an item). `open` set from code still works.
 *   disabled on an item <details>: that item alone is disabled. (Not a
 *               native <details> attribute; the element gives it meaning.)
 *
 * Behaviour
 *   Arriving at …#<id> (on load or hashchange), where <id> is an item or an
 *   element inside one, opens that item, scrolls to it and sets
 *   data-state="targeted" on it for a moment.
 *
 * State attributes (set by the element)
 *   item      data-open | data-closed, data-disabled,
 *             data-starting-style (first frame of opening),
 *             data-ending-style (while closing, until its transitions end),
 *             data-state="targeted" (just linked to)
 *   trigger   data-panel-open, data-disabled, aria-disabled="true"
 *   root      data-disabled
 *
 * Events (all bubble, dispatched on the accordion)
 *   ruter:open-change { open, reason, item }   cancelable, before an item
 *       opens or closes. reason is "trigger-press" (its summary is clicked
 *       or activated by Enter/Space) or "hash" (a link to it). When opening
 *       an item closes the open one (without `multiple`), the closing item
 *       gets its own event right after, with the same reason; cancelling
 *       either cancels both. Not fired when the app sets `open` itself.
 *   ruter:open-change-complete { open, item }  after the item's open/close
 *       transitions finish (at once without any), however it changed
 *   ruter:accordion-toggle { item, open }      after every change, as before
 */
export class RuterAccordion extends HTMLElement {
  static observedAttributes = ["multiple", "disabled"]

  #name = `ruter-accordion-${++counter}`
  #observer = new MutationObserver((records) => this.#onMutations(records))
  #ariaDisabled = new WeakMap() // trigger → its aria-disabled before the element set it
  #lifecycle = new WeakMap() // item → token of its latest open/close
  #onHashChange = () => this.#openFromHash()
  #onToggle = (event) => {
    const item = event.target
    if (item.localName !== "details" || !this.#owns(item)) return
    this.dispatchEvent(new CustomEvent("ruter:accordion-toggle", { bubbles: true, detail: { item, open: item.open } }))
  }
  // Clicks on a summary, including the ones Enter and Space make, toggle
  // its <details>; preventDefault() stops that before it happens.
  #onClick = (event) => {
    if (event.defaultPrevented) return
    const trigger = event.target.closest?.("summary")
    const item = trigger?.parentElement
    if (item?.localName !== "details" || !this.#owns(item) || this.#triggerOf(item) !== trigger) return
    // A link or control inside the summary does its own thing
    const control = event.target.closest("a[href], button, input, select, textarea, label")
    if (control && control !== trigger && trigger.contains(control)) return
    if (this.#isDisabled(item) || !this.#requestChange(item, !item.open, "trigger-press")) event.preventDefault()
  }

  get items() {
    return [...this.querySelectorAll("details")].filter((item) => this.#owns(item))
  }

  get disabled() {
    return this.hasAttribute("disabled")
  }

  set disabled(value) {
    this.toggleAttribute("disabled", !!value)
  }

  connectedCallback() {
    this.#applyExclusive()
    this.#syncAll()
    this.#observer.observe(this, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["open", "disabled"],
      attributeOldValue: true
    })
    // toggle doesn't bubble, so listen in the capture phase.
    this.addEventListener("toggle", this.#onToggle, true)
    this.addEventListener("click", this.#onClick)
    window.addEventListener("hashchange", this.#onHashChange)
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => this.#openFromHash(), { once: true })
    } else {
      this.#openFromHash()
    }
  }

  disconnectedCallback() {
    this.#observer.disconnect()
    this.removeEventListener("toggle", this.#onToggle, true)
    this.removeEventListener("click", this.#onClick)
    window.removeEventListener("hashchange", this.#onHashChange)
  }

  attributeChangedCallback(name) {
    if (!this.isConnected) return
    if (name === "multiple") this.#applyExclusive()
    else this.#syncAll()
  }

  // Items of a nested accordion belong to that one.
  #owns(item) {
    return item.parentElement?.closest("ruter-accordion") === this
  }

  #triggerOf(item) {
    return item.querySelector(":scope > summary")
  }

  #isDisabled(item) {
    return this.hasAttribute("disabled") || item.hasAttribute("disabled")
  }

  #applyExclusive() {
    const exclusive = !this.hasAttribute("multiple")
    for (const item of this.items) {
      if (exclusive) item.name = this.#name
      else if (item.name === this.#name) item.removeAttribute("name")
    }
  }

  #onMutations(records) {
    let childList = false
    for (const record of records) {
      if (record.type === "childList") {
        childList = true
        continue
      }
      const item = record.target
      if (item.localName !== "details" || !this.#owns(item)) continue
      this.#sync(item)
      if (record.attributeName === "open" && (record.oldValue !== null) !== item.open) this.#animate(item)
    }
    if (childList) {
      this.#applyExclusive()
      this.#syncAll()
    }
  }

  #syncAll() {
    this.toggleAttribute("data-disabled", this.hasAttribute("disabled"))
    for (const item of this.items) this.#sync(item)
  }

  #sync(item) {
    const open = item.open
    const disabled = this.#isDisabled(item)
    item.toggleAttribute("data-open", open)
    item.toggleAttribute("data-closed", !open)
    item.toggleAttribute("data-disabled", disabled)
    const trigger = this.#triggerOf(item)
    if (!trigger) return
    trigger.toggleAttribute("data-panel-open", open)
    trigger.toggleAttribute("data-disabled", disabled)
    if (disabled) {
      if (!this.#ariaDisabled.has(trigger)) this.#ariaDisabled.set(trigger, trigger.getAttribute("aria-disabled"))
      trigger.setAttribute("aria-disabled", "true")
    } else if (this.#ariaDisabled.has(trigger)) {
      const before = this.#ariaDisabled.get(trigger)
      this.#ariaDisabled.delete(trigger)
      if (before == null) trigger.removeAttribute("aria-disabled")
      else trigger.setAttribute("aria-disabled", before)
    }
  }

  // Asks before `item` opens or closes, and before the item that opening it
  // would close. False if a listener cancelled.
  #requestChange(item, open, reason) {
    const closing = open && !this.hasAttribute("multiple") ? this.items.filter((other) => other !== item && other.open) : []
    for (const [target, next] of [[item, open], ...closing.map((other) => [other, false])]) {
      const event = new CustomEvent("ruter:open-change", {
        bubbles: true,
        cancelable: true,
        detail: { open: next, reason, item: target }
      })
      if (!this.dispatchEvent(event)) return false
    }
    return true
  }

  // data-starting-style for the first frame of opening, data-ending-style
  // while closing; then ruter:open-change-complete once the item's own
  // transitions and animations, and ::details-content's slide, have finished.
  #animate(item) {
    const open = item.open
    const token = {}
    const start = performance.now()
    this.#lifecycle.set(item, token)
    item.removeAttribute(open ? "data-ending-style" : "data-starting-style")
    item.setAttribute(open ? "data-starting-style" : "data-ending-style", "")
    requestAnimationFrame(() =>
      requestAnimationFrame(async () => {
        if (this.#lifecycle.get(item) !== token) return
        item.removeAttribute("data-starting-style")
        const animations = item
          .getAnimations({ subtree: true })
          .filter((a) => a.effect?.target === item && a.effect.getComputedTiming().endTime !== Infinity)
        const slide = Math.max(0, start + detailsContentTime(item) - performance.now())
        await Promise.allSettled([
          ...animations.map((a) => a.finished),
          new Promise((resolve) => setTimeout(resolve, slide))
        ])
        if (this.#lifecycle.get(item) !== token) return
        item.removeAttribute("data-ending-style")
        this.dispatchEvent(new CustomEvent("ruter:open-change-complete", { bubbles: true, detail: { open, item } }))
      })
    )
  }

  #openFromHash() {
    const id = decodeURIComponent(location.hash.slice(1))
    const target = id && document.getElementById(id)
    if (!target || !this.contains(target)) return
    const item = target.closest("details")
    if (!item || !this.#owns(item)) return

    if (!item.open && !this.#isDisabled(item) && this.#requestChange(item, true, "hash")) item.open = true
    const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches
    target.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" })

    item.dataset.state = "targeted"
    setTimeout(() => {
      if (item.dataset.state === "targeted") delete item.dataset.state
    }, 2200)
  }
}
