let counter = 0

const anchorSupported = typeof CSS !== "undefined" && CSS.supports?.("anchor-name: --ruter")

/**
 * <ruter-menu> — a button that opens a panel of links or actions: navigation
 * dropdowns, small option lists. Built on the Popover API, so the panel sits
 * in the top layer (above maps and sticky headers) and closes on Escape or a
 * click outside. Positioned with CSS anchor positioning, with a JS fallback.
 *
 *   <ruter-menu>
 *     <button type="button" data-part="trigger">
 *       Ruter <span data-part="chevron" aria-hidden="true"></span>
 *     </button>
 *     <div data-part="panel">
 *       <a data-part="item" href="/ruter/national" aria-current="page">
 *         <span data-part="swatch" style="--ruter-swatch: #2a5caa"></span>
 *         National Cykelrute
 *       </a>
 *     </div>
 *   </ruter-menu>
 *
 * Attributes
 *   placement   start | end   which edge of the trigger the panel aligns to (default start)
 *
 * State
 *   data-state="open|closed" on <ruter-menu>; aria-expanded on the trigger.
 *
 * Keyboard
 *   ArrowDown / ArrowUp on the trigger opens the panel at the first / last item.
 *   Inside the panel: ArrowDown / ArrowUp, Home / End move between items.
 *   Escape closes and returns focus to the trigger; tabbing out closes.
 *
 * Methods: show(), hide(), toggle()
 * Events:  ruter:menu-toggle { open }, ruter:menu-select { item }
 *
 * Without JavaScript the panel stays hidden, so keep the same links reachable
 * elsewhere (e.g. a footer or a mobile menu).
 */
export class RuterMenu extends HTMLElement {
  #trigger = null
  #panel = null
  #uid = `ruter-menu-${++counter}`
  #reposition = () => this.#placeFallback()

  get trigger() {
    return this.#trigger
  }

  get panel() {
    return this.#panel
  }

  get open() {
    return !!this.#panel?.matches(":popover-open")
  }

  connectedCallback() {
    this.#trigger = this.querySelector('[data-part="trigger"]')
    this.#panel = this.querySelector('[data-part="panel"]')
    if (!this.#trigger || !this.#panel) {
      console.warn("<ruter-menu> needs a [data-part=trigger] and a [data-part=panel]")
      return
    }

    this.#panel.id ||= `${this.#uid}-panel`
    this.#panel.popover = "auto"
    this.#trigger.popoverTargetElement = this.#panel
    this.#trigger.setAttribute("aria-controls", this.#panel.id)
    this.#setState(false)

    if (anchorSupported) {
      const anchor = `--${this.#uid}`
      this.#trigger.style.setProperty("anchor-name", anchor)
      this.#panel.style.setProperty("position-anchor", anchor)
    }

    this.#panel.addEventListener("beforetoggle", this.#onBeforeToggle)
    this.#panel.addEventListener("toggle", this.#onToggle)
    this.#panel.addEventListener("keydown", this.#onPanelKeydown)
    this.#panel.addEventListener("click", this.#onPanelClick)
    this.#trigger.addEventListener("keydown", this.#onTriggerKeydown)
    this.addEventListener("focusout", this.#onFocusOut)
  }

  disconnectedCallback() {
    this.#panel?.removeEventListener("beforetoggle", this.#onBeforeToggle)
    this.#panel?.removeEventListener("toggle", this.#onToggle)
    this.#panel?.removeEventListener("keydown", this.#onPanelKeydown)
    this.#panel?.removeEventListener("click", this.#onPanelClick)
    this.#trigger?.removeEventListener("keydown", this.#onTriggerKeydown)
    this.removeEventListener("focusout", this.#onFocusOut)
    this.#stopFallback()
  }

  show() {
    if (!this.open) this.#panel?.showPopover()
  }

  hide() {
    if (this.open) this.#panel?.hidePopover()
  }

  toggle() {
    this.open ? this.hide() : this.show()
  }

  #items() {
    return [...this.#panel.querySelectorAll('[data-part="item"]')].filter(
      (item) => !item.matches(":disabled, [aria-disabled=true]")
    )
  }

  #setState(open) {
    this.dataset.state = open ? "open" : "closed"
    this.#trigger.setAttribute("aria-expanded", String(open))
  }

  // beforetoggle fires synchronously, so state is right straight after show()/hide().
  #onBeforeToggle = (event) => this.#setState(event.newState === "open")

  #onToggle = (event) => {
    const open = event.newState === "open"
    if (open) this.#startFallback()
    else this.#stopFallback()
    this.dispatchEvent(new CustomEvent("ruter:menu-toggle", { bubbles: true, detail: { open } }))
  }

  #onTriggerKeydown = (event) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return
    event.preventDefault()
    this.show()
    const items = this.#items()
    ;(event.key === "ArrowDown" ? items[0] : items.at(-1))?.focus()
  }

  #onPanelKeydown = (event) => {
    const items = this.#items()
    const index = items.indexOf(document.activeElement)
    let next = null
    if (event.key === "ArrowDown") next = items[(index + 1) % items.length]
    else if (event.key === "ArrowUp") next = items[(index - 1 + items.length) % items.length]
    else if (event.key === "Home") next = items[0]
    else if (event.key === "End") next = items.at(-1)
    else if (event.key === "Escape") {
      event.preventDefault()
      this.hide()
      this.#trigger.focus()
      return
    }
    if (next) {
      event.preventDefault()
      next.focus()
    }
  }

  #onPanelClick = (event) => {
    const item = event.target.closest('[data-part="item"]')
    if (!item || !this.#panel.contains(item)) return
    if (item.matches("[aria-disabled=true]")) {
      event.preventDefault()
      return
    }
    this.dispatchEvent(new CustomEvent("ruter:menu-select", { bubbles: true, detail: { item } }))
    this.hide()
  }

  #onFocusOut = (event) => {
    if (this.open && event.relatedTarget && !this.contains(event.relatedTarget)) this.hide()
  }

  // Browsers without CSS anchor positioning: place the panel under the trigger.
  #startFallback() {
    if (anchorSupported) return
    this.#placeFallback()
    addEventListener("scroll", this.#reposition, { passive: true, capture: true })
    addEventListener("resize", this.#reposition, { passive: true })
  }

  #stopFallback() {
    removeEventListener("scroll", this.#reposition, { capture: true })
    removeEventListener("resize", this.#reposition)
  }

  #placeFallback() {
    if (!this.open) return
    const rect = this.#trigger.getBoundingClientRect()
    const panel = this.#panel
    const gap = parseFloat(getComputedStyle(panel).marginBlockStart) || 0
    panel.style.inset = "auto"
    panel.style.margin = "0"
    panel.style.top = `${rect.bottom + gap}px`
    if (this.getAttribute("placement") === "end") {
      panel.style.left = "auto"
      panel.style.right = `${document.documentElement.clientWidth - rect.right}px`
    } else {
      panel.style.right = "auto"
      panel.style.left = `${rect.left}px`
    }
  }
}
