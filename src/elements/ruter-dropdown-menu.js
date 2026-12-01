let counter = 0

const anchorSupported = typeof CSS !== "undefined" && CSS.supports?.("anchor-name: --ruter")

/**
 * <ruter-dropdown-menu> — a button that opens a list of links or actions: navigation
 * dropdowns, small option lists. Built on the Popover API, so the content sits
 * in the top layer (above maps and sticky headers) and closes on Escape or a
 * click outside. Positioned with CSS anchor positioning, with a JS fallback.
 *
 *   <ruter-dropdown-menu>
 *     <button type="button" data-part="trigger">
 *       Ruter <span data-part="chevron" aria-hidden="true"></span>
 *     </button>
 *     <div data-part="content">
 *       <a data-part="item" href="/ruter/national" aria-current="page">
 *         <span data-part="swatch" style="--ruter-swatch: #2a5caa"></span>
 *         National Cykelrute
 *       </a>
 *     </div>
 *   </ruter-dropdown-menu>
 *
 * Attributes
 *   placement   start | end   which edge of the trigger the content aligns to (default start)
 *
 * State
 *   data-state="open|closed" on <ruter-dropdown-menu>; aria-expanded on the trigger.
 *
 * Keyboard
 *   ArrowDown / ArrowUp on the trigger opens the content at the first / last item.
 *   Inside the content: ArrowDown / ArrowUp, Home / End move between items.
 *   Escape closes and returns focus to the trigger; tabbing out closes.
 *
 * Methods: show(), hide(), toggle()
 * Events:  ruter:dropdown-menu-toggle { open }, ruter:dropdown-menu-select { item }
 *
 * Without JavaScript the content stays hidden, so keep the same links reachable
 * elsewhere (e.g. a footer or a mobile menu).
 */
export class RuterDropdownMenu extends HTMLElement {
  #trigger = null
  #content = null
  #uid = `ruter-dropdown-menu-${++counter}`
  #reposition = () => this.#placeFallback()

  get trigger() {
    return this.#trigger
  }

  get content() {
    return this.#content
  }

  get open() {
    return !!this.#content?.matches(":popover-open")
  }

  connectedCallback() {
    this.#trigger = this.querySelector('[data-part="trigger"]')
    this.#content = this.querySelector('[data-part="content"]')
    if (!this.#trigger || !this.#content) {
      console.warn("<ruter-dropdown-menu> needs a [data-part=trigger] and a [data-part=content]")
      return
    }

    this.#content.id ||= `${this.#uid}-content`
    this.#content.popover = "auto"
    this.#trigger.popoverTargetElement = this.#content
    this.#trigger.setAttribute("aria-controls", this.#content.id)
    this.#setState(false)

    if (anchorSupported) {
      const anchor = `--${this.#uid}`
      this.#trigger.style.setProperty("anchor-name", anchor)
      this.#content.style.setProperty("position-anchor", anchor)
    }

    this.#content.addEventListener("beforetoggle", this.#onBeforeToggle)
    this.#content.addEventListener("toggle", this.#onToggle)
    this.#content.addEventListener("keydown", this.#onContentKeydown)
    this.#content.addEventListener("click", this.#onContentClick)
    this.#trigger.addEventListener("keydown", this.#onTriggerKeydown)
    this.addEventListener("focusout", this.#onFocusOut)
  }

  disconnectedCallback() {
    this.#content?.removeEventListener("beforetoggle", this.#onBeforeToggle)
    this.#content?.removeEventListener("toggle", this.#onToggle)
    this.#content?.removeEventListener("keydown", this.#onContentKeydown)
    this.#content?.removeEventListener("click", this.#onContentClick)
    this.#trigger?.removeEventListener("keydown", this.#onTriggerKeydown)
    this.removeEventListener("focusout", this.#onFocusOut)
    this.#stopFallback()
  }

  show() {
    if (!this.open) this.#content?.showPopover()
  }

  hide() {
    if (this.open) this.#content?.hidePopover()
  }

  toggle() {
    this.open ? this.hide() : this.show()
  }

  #items() {
    return [...this.#content.querySelectorAll('[data-part="item"]')].filter(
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
    this.dispatchEvent(new CustomEvent("ruter:dropdown-menu-toggle", { bubbles: true, detail: { open } }))
  }

  #onTriggerKeydown = (event) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return
    event.preventDefault()
    this.show()
    const items = this.#items()
    ;(event.key === "ArrowDown" ? items[0] : items.at(-1))?.focus()
  }

  #onContentKeydown = (event) => {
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

  #onContentClick = (event) => {
    const item = event.target.closest('[data-part="item"]')
    if (!item || !this.#content.contains(item)) return
    if (item.matches("[aria-disabled=true]")) {
      event.preventDefault()
      return
    }
    this.dispatchEvent(new CustomEvent("ruter:dropdown-menu-select", { bubbles: true, detail: { item } }))
    this.hide()
  }

  #onFocusOut = (event) => {
    if (this.open && event.relatedTarget && !this.contains(event.relatedTarget)) this.hide()
  }

  // Browsers without CSS anchor positioning: place the content under the trigger.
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
    const content = this.#content
    const gap = parseFloat(getComputedStyle(content).marginBlockStart) || 0
    content.style.inset = "auto"
    content.style.margin = "0"
    content.style.top = `${rect.bottom + gap}px`
    if (this.getAttribute("placement") === "end") {
      content.style.left = "auto"
      content.style.right = `${document.documentElement.clientWidth - rect.right}px`
    } else {
      content.style.right = "auto"
      content.style.left = `${rect.left}px`
    }
  }
}
