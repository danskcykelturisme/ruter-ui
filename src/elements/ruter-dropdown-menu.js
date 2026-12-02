let counter = 0

const anchorSupported = typeof CSS !== "undefined" && CSS.supports?.("anchor-name: --ruter")

const SIDES = ["top", "right", "bottom", "left", "inline-start", "inline-end"]
const ALIGNS = ["start", "center", "end"]
const OPPOSITE = { top: "bottom", bottom: "top", left: "right", right: "left" }
const OFFSETS = { "side-offset": "--_ruter-dropdown-menu-side-offset", "align-offset": "--_ruter-dropdown-menu-align-offset" }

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
 * Attributes (positioning as Base UI's Menu.Positioner)
 *   side          top | right | bottom | left | inline-start | inline-end
 *                 the trigger's edge the content opens from (default bottom)
 *   align         start | center | end   where along that edge (default start)
 *   side-offset   px between the trigger and the content (default 6, the theme's)
 *   align-offset  px to shift the content along the edge, away from its aligned edge
 *   placement     start | end   old name for align, used when align is absent
 *   size          sm | md | lg  the items' height (size the trigger on its own element)
 *
 *   The content flips to the other side, or the other alignment, when it would
 *   overflow the viewport.
 *
 * State
 *   data-state="open|closed" on <ruter-dropdown-menu>; aria-expanded on the trigger.
 *   data-side and data-align on <ruter-dropdown-menu> and the content: the side and
 *   alignment the content actually opened with, after any flip (side and align
 *   until it first opens), as Base UI's.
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

  static observedAttributes = ["side", "align", "placement", "side-offset", "align-offset"]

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

    this.#applyOffsets()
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

  attributeChangedCallback(name) {
    if (!this.#content) return
    if (name in OFFSETS) this.#applyOffsets()
    this.#place()
  }

  get side() {
    const side = this.getAttribute("side")
    return SIDES.includes(side) ? side : "bottom"
  }

  set side(value) {
    this.setAttribute("side", value)
  }

  get align() {
    const align = this.getAttribute("align") ?? this.getAttribute("placement")
    return ALIGNS.includes(align) ? align : "start"
  }

  set align(value) {
    this.setAttribute("align", value)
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

  // The theme places the content with margins from these; unset, its defaults apply.
  #applyOffsets() {
    for (const [attribute, property] of Object.entries(OFFSETS)) {
      const value = parseFloat(this.getAttribute(attribute))
      if (Number.isFinite(value)) this.#content.style.setProperty(property, `${value}px`)
      else this.#content.style.removeProperty(property)
    }
  }

  // While open, follow the trigger: place the content in script where CSS anchor
  // positioning isn't supported, and keep data-side / data-align on whichever
  // side and alignment it ended up with.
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
    this.#placeFallback()
    this.#setPlacement(...this.#measure())
  }

  // The side and alignment the content is actually on, read off where it is,
  // since anchor positioning doesn't say which of its fallbacks it used.
  #measure() {
    const t = this.#trigger.getBoundingClientRect()
    const c = this.#content.getBoundingClientRect()
    const style = getComputedStyle(this.#content)
    const rtl = style.direction === "rtl"
    const offset = parseFloat(style.getPropertyValue(OFFSETS["align-offset"])) || 0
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

    // Each physical edge as [content, trigger]; align-offset moves the content
    // away from the edge it's aligned to, so inward from either one.
    const near = ([a, b]) => Math.abs(a - b) < 1
    const vertical = side === "top" || side === "bottom"
    const edges = vertical
      ? { left: [c.left, t.left + offset], right: [c.right, t.right - offset], middle: [c.left + c.width / 2, t.left + t.width / 2] }
      : { left: [c.top, t.top + offset], right: [c.bottom, t.bottom - offset], middle: [c.top + c.height / 2, t.top + t.height / 2] }
    const first = vertical && rtl ? "right" : "left"
    const last = first === "left" ? "right" : "left"
    const fits = { start: near(edges[first]), center: near(edges.middle), end: near(edges[last]) }
    const align = fits[this.align] ? this.align : (ALIGNS.find((a) => fits[a]) ?? this.align)
    return [side, align]
  }

  #placeFallback() {
    if (anchorSupported || !this.open) return
    const content = this.#content
    const style = getComputedStyle(content)
    const rtl = style.direction === "rtl"
    const sideOffset = parseFloat(style.getPropertyValue(OFFSETS["side-offset"])) || 0
    const alignOffset = parseFloat(style.getPropertyValue(OFFSETS["align-offset"])) || 0
    const t = this.#trigger.getBoundingClientRect()
    const w = content.offsetWidth
    const h = content.offsetHeight
    const vw = document.documentElement.clientWidth
    const vh = document.documentElement.clientHeight

    let side = this.side
    if (side === "inline-start") side = rtl ? "right" : "left"
    if (side === "inline-end") side = rtl ? "left" : "right"
    const fits = {
      top: t.top - sideOffset - h >= 0,
      bottom: t.bottom + sideOffset + h <= vh,
      left: t.left - sideOffset - w >= 0,
      right: t.right + sideOffset + w <= vw
    }
    if (!fits[side] && fits[OPPOSITE[side]]) side = OPPOSITE[side]

    // Along the edge, physically: start is the trigger's left or top edge.
    const along = (start, size, own, align) =>
      align === "center" ? start + (size - own) / 2 : align === "start" ? start + alignOffset : start + size - own - alignOffset
    const flip = { start: "end", end: "start", center: "center" }
    const vertical = side === "top" || side === "bottom"
    const align = vertical && rtl ? flip[this.align] : this.align
    // Flip the alignment too when it would overflow and the other one doesn't.
    const place = (start, size, own, room) => {
      const placed = along(start, size, own, align)
      if (placed >= 0 && placed + own <= room) return placed
      const flipped = along(start, size, own, flip[align])
      return flipped >= 0 && flipped + own <= room ? flipped : placed
    }
    let x, y
    if (vertical) {
      y = side === "bottom" ? t.bottom + sideOffset : t.top - sideOffset - h
      x = place(t.left, t.width, w, vw)
    } else {
      x = side === "right" ? t.right + sideOffset : t.left - sideOffset - w
      y = place(t.top, t.height, h, vh)
    }

    content.style.inset = "auto"
    content.style.margin = "0"
    content.style.left = `${Math.max(0, Math.min(x, vw - w))}px`
    content.style.top = `${Math.max(0, Math.min(y, vh - h))}px`
  }
}
