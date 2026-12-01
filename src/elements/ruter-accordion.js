let counter = 0

/**
 * <ruter-accordion> — a group of native <details>. Works without JavaScript;
 * the element adds one-open-at-a-time and opening the entry a link points to.
 *
 *   <ruter-accordion [multiple]>
 *     <details data-part="item" id="tip-faerger">
 *       <summary data-part="trigger">
 *         Kan jeg tage cyklen med på de danske færger?
 *         <span data-part="marker" aria-hidden="true"></span>
 *       </summary>
 *       <div data-part="content">…</div>
 *     </details>
 *   </ruter-accordion>
 *
 * Attributes
 *   multiple    items open and close independently. Without it only one
 *               item is open at a time (native <details name>, set once
 *               the element is defined; without JavaScript items are
 *               always independent)
 *
 * Behaviour
 *   Arriving at …#<id> (on load or hashchange), where <id> is an item or an
 *   element inside one, opens that item, scrolls to it and sets
 *   data-state="targeted" on it for a moment.
 *
 * Events
 *   ruter:accordion-toggle { item, open }
 */
export class RuterAccordion extends HTMLElement {
  static observedAttributes = ["multiple"]

  #name = `ruter-accordion-${++counter}`
  #observer = new MutationObserver(() => this.#applyExclusive())
  #onHashChange = () => this.#openFromHash()
  #onToggle = (event) => {
    const item = event.target
    if (item.localName !== "details" || !this.#owns(item)) return
    this.dispatchEvent(new CustomEvent("ruter:accordion-toggle", { bubbles: true, detail: { item, open: item.open } }))
  }

  get items() {
    return [...this.querySelectorAll("details")].filter((item) => this.#owns(item))
  }

  connectedCallback() {
    this.#applyExclusive()
    this.#observer.observe(this, { childList: true, subtree: true })
    // toggle doesn't bubble, so listen in the capture phase.
    this.addEventListener("toggle", this.#onToggle, true)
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
    window.removeEventListener("hashchange", this.#onHashChange)
  }

  attributeChangedCallback() {
    if (this.isConnected) this.#applyExclusive()
  }

  // Items of a nested accordion belong to that one.
  #owns(item) {
    return item.parentElement?.closest("ruter-accordion") === this
  }

  #applyExclusive() {
    const exclusive = !this.hasAttribute("multiple")
    for (const item of this.items) {
      if (exclusive) item.name = this.#name
      else if (item.name === this.#name) item.removeAttribute("name")
    }
  }

  #openFromHash() {
    const id = decodeURIComponent(location.hash.slice(1))
    const target = id && document.getElementById(id)
    if (!target || !this.contains(target)) return
    const item = target.closest("details")
    if (!item || !this.#owns(item)) return

    item.open = true
    const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches
    target.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" })

    item.dataset.state = "targeted"
    setTimeout(() => {
      if (item.dataset.state === "targeted") delete item.dataset.state
    }, 2200)
  }
}
