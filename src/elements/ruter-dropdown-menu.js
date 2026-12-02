let counter = 0

const anchorSupported = typeof CSS !== "undefined" && CSS.supports?.("anchor-name: --ruter")

const SIDES = ["bottom", "top", "left", "right", "inline-start", "inline-end"]
const ALIGNS = ["start", "center", "end"]
const OPPOSITE = { top: "bottom", bottom: "top", left: "right", right: "left" }

/**
 * <ruter-dropdown-menu> — a trigger that opens a list of links or actions: navigation
 * dropdowns, small option lists. Built on the Popover API, so the content sits
 * in the top layer (above maps and sticky headers) and closes on Escape or a
 * click outside. Positioned with CSS anchor positioning, with a JS fallback.
 *
 * The trigger is whatever element carries [data-part="trigger"], styled however
 * the app likes: usually a <button> inside a <ruter-button>, but a badge, an
 * avatar or a bit of text work too. The menu adds behaviour to it, never looks.
 *
 *   <ruter-dropdown-menu>
 *     <ruter-button variant="ghost">
 *       <button type="button" data-part="trigger">
 *         Ruter <ruter-icon data-part="icon" name="chevron-down"></ruter-icon>
 *       </button>
 *     </ruter-button>
 *     <div data-part="content">
 *       <a data-part="item" href="/ruter/national" aria-current="page">
 *         <span data-part="swatch" style="--ruter-swatch: #2a5caa"></span>
 *         National Cykelrute
 *       </a>
 *     </div>
 *   </ruter-dropdown-menu>
 *
 * Trigger
 *   A <button> (or <input type=button>) opens the content natively (popovertarget).
 *   Any other element gets role="button" and tabindex="0" unless it has its own,
 *   and opens on click, Enter or Space. aria-disabled="true" disables either.
 *
 * What's drawn in the trigger, an icon included, is the app's. To turn a caret
 * while open, rotate it off the trigger's aria-expanded="true" (and the menu's
 * data-side, if it should follow a flip). The `chevron` part is deprecated.
 *
 * Attributes
 *   side        bottom | top | left | right | inline-start | inline-end
 *               which side of the trigger the content opens on (default bottom)
 *   align       start | center | end   where along that side (default start)
 *   size        sm | md | lg  the items' height (size the trigger on its own element)
 *   placement   deprecated: placement="end" is align="end"
 *
 * The content flips to the opposite side (and alignment) when it would overflow.
 *
 * State
 *   data-state="open|closed" on <ruter-dropdown-menu>; aria-expanded on the trigger.
 *   data-side and data-align on <ruter-dropdown-menu> and the content: the side and
 *   alignment the content actually opened with, after any flip (side and align
 *   until it first opens).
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
  #native = false
  #openAtPointerDown = null
  #reposition = () => this.#place()

  static observedAttributes = ["side", "align", "placement"]

  /** The side asked for (the side attribute, or bottom). data-side has the one it opened on. */
  get side() {
    const side = this.getAttribute("side")
    return SIDES.includes(side) ? side : "bottom"
  }

  set side(value) {
    this.setAttribute("side", value)
  }

  /** The alignment asked for (align, or end for the deprecated placement="end", or start). */
  get align() {
    const align = this.getAttribute("align") ?? (this.getAttribute("placement") === "end" ? "end" : null)
    return ALIGNS.includes(align) ? align : "start"
  }

  set align(value) {
    this.setAttribute("align", value)
  }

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
    this.#content = this.querySelector('[data-part="content"]')
    // The first trigger that isn't inside the content (where a nested menu's could be).
    this.#trigger = [...this.querySelectorAll('[data-part="trigger"]')].find(
      (el) => !this.#content?.contains(el)
    )
    if (!this.#trigger || !this.#content) {
      console.warn("<ruter-dropdown-menu> needs a [data-part=trigger] and a [data-part=content]")
      return
    }

    this.#content.id ||= `${this.#uid}-content`
    this.#content.popover = "auto"
    // Buttons get the browser's own invoker behaviour; anything else is made into one.
    this.#native = "popoverTargetElement" in this.#trigger
    if (this.#native) {
      this.#trigger.popoverTargetElement = this.#content
    } else {
      if (!this.#trigger.hasAttribute("role")) this.#trigger.setAttribute("role", "button")
      if (!this.#trigger.hasAttribute("tabindex")) this.#trigger.tabIndex = 0
    }
    this.#trigger.setAttribute("aria-controls", this.#content.id)
    this.#setState(false)
    this.#setPlacement(this.side, this.align)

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
    this.#trigger.addEventListener("pointerdown", this.#onTriggerPointerDown)
    this.#trigger.addEventListener("click", this.#onTriggerClick)
    this.addEventListener("focusout", this.#onFocusOut)
  }

  disconnectedCallback() {
    this.#content?.removeEventListener("beforetoggle", this.#onBeforeToggle)
    this.#content?.removeEventListener("toggle", this.#onToggle)
    this.#content?.removeEventListener("keydown", this.#onContentKeydown)
    this.#content?.removeEventListener("click", this.#onContentClick)
    this.#trigger?.removeEventListener("keydown", this.#onTriggerKeydown)
    this.#trigger?.removeEventListener("pointerdown", this.#onTriggerPointerDown)
    this.#trigger?.removeEventListener("click", this.#onTriggerClick)
    this.removeEventListener("focusout", this.#onFocusOut)
    this.#stopTracking()
  }

  attributeChangedCallback() {
    if (this.#content) this.#place()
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

  #setPlacement(side, align) {
    for (const el of [this, this.#content]) {
      el.dataset.side = side
      el.dataset.align = align
    }
  }

  // beforetoggle fires synchronously, so state is right straight after show()/hide().
  #onBeforeToggle = (event) => {
    const open = event.newState === "open"
    this.#setState(open)
    if (!open) return
    this.#setPlacement(this.side, this.align)
    // The toggle event can come after the first paint; a frame callback can't.
    requestAnimationFrame(() => this.#place())
  }

  #onToggle = (event) => {
    const open = event.newState === "open"
    if (open) this.#startTracking()
    else this.#stopTracking()
    this.dispatchEvent(new CustomEvent("ruter:dropdown-menu-toggle", { bubbles: true, detail: { open } }))
  }

  #triggerDisabled() {
    return this.#trigger.matches(":disabled, [aria-disabled=true]")
  }

  // A pointerdown outside the open content light-dismisses it before the click
  // lands, so remember whether it was open: a click on the trigger then closes it.
  #onTriggerPointerDown = () => {
    this.#openAtPointerDown = this.open
  }

  #onTriggerClick = (event) => {
    const wasOpen = this.#openAtPointerDown ?? this.open
    this.#openAtPointerDown = null
    // Cancelling the click also stops a button's popovertarget.
    if (this.#triggerDisabled()) return event.preventDefault()
    if (this.#native) return
    event.preventDefault()
    wasOpen ? this.hide() : this.show()
  }

  #onTriggerKeydown = (event) => {
    if (this.#triggerDisabled()) {
      if (!this.#native && (event.key === "Enter" || event.key === " ")) event.preventDefault()
      return
    }
    if (!this.#native && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault()
      this.toggle()
      return
    }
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

  // While open, follow the trigger: place the content where CSS anchor positioning
  // isn't supported, and keep data-side / data-align on whichever side it ended up.
  #startTracking() {
    this.#place()
    addEventListener("scroll", this.#reposition, { passive: true, capture: true })
    addEventListener("resize", this.#reposition, { passive: true })
  }

  #stopTracking() {
    removeEventListener("scroll", this.#reposition, { capture: true })
    removeEventListener("resize", this.#reposition)
  }

  #place() {
    if (!this.open) return this.#setPlacement(this.side, this.align)
    if (!anchorSupported) this.#placeFallback()
    this.#setPlacement(...this.#measure())
  }

  #rtl() {
    return getComputedStyle(this).direction === "rtl"
  }

  // The side and alignment the content is actually on, read off where it is,
  // since anchor positioning doesn't say which of its fallbacks it used.
  #measure() {
    const t = this.#trigger.getBoundingClientRect()
    const c = this.#content.getBoundingClientRect()
    const rtl = this.#rtl()
    let side
    if (c.top >= t.bottom - 1) side = "bottom"
    else if (c.bottom <= t.top + 1) side = "top"
    else if (c.left >= t.right - 1) side = "right"
    else if (c.right <= t.left + 1) side = "left"
    else return [this.side, this.align]

    // Report a logical side asked for as a logical side
    if (this.side.startsWith("inline-") && (side === "left" || side === "right")) {
      side = (side === "left") !== rtl ? "inline-start" : "inline-end"
    }

    const near = (a, b) => Math.abs(a - b) < 1
    const across = side === "top" || side === "bottom"
    const fits = across
      ? {
          start: near(rtl ? c.right : c.left, rtl ? t.right : t.left),
          center: near(c.left + c.width / 2, t.left + t.width / 2),
          end: near(rtl ? c.left : c.right, rtl ? t.left : t.right)
        }
      : {
          start: near(c.top, t.top),
          center: near(c.top + c.height / 2, t.top + t.height / 2),
          end: near(c.bottom, t.bottom)
        }
    const align = fits[this.align] ? this.align : (ALIGNS.find((a) => fits[a]) ?? this.align)
    return [side, align]
  }

  // Browsers without CSS anchor positioning: place the content from the trigger's
  // rect, flipping to the opposite side when it doesn't fit and that side has more
  // room. The theme's margin on the side facing the trigger stays the gap.
  #placeFallback() {
    const t = this.#trigger.getBoundingClientRect()
    const content = this.#content
    const style = content.style
    style.inset = "auto"
    style.margin = ""
    const rtl = this.#rtl()
    const vw = document.documentElement.clientWidth
    const vh = document.documentElement.clientHeight
    const cs = getComputedStyle(content)
    const margin = ["Top", "Right", "Bottom", "Left"].map((edge) => cs[`margin${edge}`])

    let side = this.side
    if (side === "inline-start") side = rtl ? "right" : "left"
    if (side === "inline-end") side = rtl ? "left" : "right"
    const vertical = side === "top" || side === "bottom"
    const room = { top: t.top, bottom: vh - t.bottom, left: t.left, right: vw - t.right }
    const size = vertical
      ? content.offsetHeight + parseFloat(margin[0]) + parseFloat(margin[2])
      : content.offsetWidth + parseFloat(margin[1]) + parseFloat(margin[3])
    if (size > room[side] && room[OPPOSITE[side]] > room[side]) {
      side = OPPOSITE[side]
      const [top, right, bottom, left] = margin
      style.margin = vertical ? `${bottom} ${right} ${top} ${left}` : `${top} ${left} ${bottom} ${right}`
    }

    if (side === "bottom") style.top = `${t.bottom}px`
    else if (side === "top") style.bottom = `${vh - t.top}px`
    else if (side === "right") style.left = `${t.right}px`
    else style.right = `${vw - t.left}px`

    const align = this.align
    if (vertical) {
      if (align === "center") style.left = `${t.left + (t.width - content.offsetWidth) / 2}px`
      else if ((align === "start") !== rtl) style.left = `${t.left}px`
      else style.right = `${vw - t.right}px`
    } else {
      if (align === "center") style.top = `${t.top + (t.height - content.offsetHeight) / 2}px`
      else if (align === "start") style.top = `${t.top}px`
      else style.bottom = `${vh - t.bottom}px`
    }
  }
}
