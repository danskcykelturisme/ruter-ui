let counter = 0

const anchorSupported = typeof CSS !== "undefined" && CSS.supports?.("anchor-name: --ruter")

const SIDES = ["top", "right", "bottom", "left", "inline-start", "inline-end"]
const ALIGNS = ["start", "center", "end"]
const OPPOSITE = { top: "bottom", bottom: "top", left: "right", right: "left" }
const OFFSETS = { "side-offset": "--_ruter-dropdown-menu-side-offset", "align-offset": "--_ruter-dropdown-menu-align-offset" }
const DISABLED = ":disabled, [aria-disabled=true]"
const TYPEAHEAD_MS = 500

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
 * Menu or navigation
 *   With links among the items it stays a disclosure (a button and a list of
 *   links, as APG's disclosure navigation): no menu roles. When no item is a
 *   link (all actions), it is an ARIA menu: the content gets role="menu", items
 *   role="menuitem", separators role="separator" (each unless it has a role of
 *   its own) and the trigger aria-haspopup="menu".
 *
 * What's drawn in the trigger, an icon included, is the app's. To turn a caret
 * while open, rotate it off the trigger's aria-expanded="true" (and the menu's
 * data-side, if it should follow a flip). The `chevron` part is deprecated.
 *
 * Attributes (positioning as Base UI's Menu.Positioner)
 *   open          reflects whether it's open; set or remove it (or .open) to open
 *                 or close it without a ruter:open-change event
 *   side          top | right | bottom | left | inline-start | inline-end
 *                 the trigger's edge the content opens from (default bottom)
 *   align         start | center | end   where along that edge (default start)
 *   side-offset   px between the trigger and the content (default 6, the theme's)
 *   align-offset  px to shift the content along the edge, away from its aligned edge
 *   placement     start | end   deprecated: the old name for align, used when align is absent
 *   size          sm | md | lg  the items' height (size the trigger on its own element)
 *
 *   The content flips to the other side, or the other alignment, when it would
 *   overflow the viewport.
 *
 * Item attributes
 *   data-close-on-click="false"   choosing the item leaves the menu open
 *   data-label                    the text typeahead matches (default: its text)
 *
 * State
 *   data-state="open|closed" and open on <ruter-dropdown-menu>
 *   trigger: aria-expanded, data-popup-open while open, data-disabled while disabled
 *   content: data-open | data-closed, data-starting-style for a frame as it opens,
 *            data-ending-style while it animates closed
 *   data-side and data-align on <ruter-dropdown-menu> and the content: the side and
 *   alignment the content actually opened with, after any flip (side and align
 *   until it first opens), as Base UI's.
 *   item:    data-highlighted while focused, data-disabled while disabled
 *
 *   The content leaves the top layer as soon as it closes, so an exit animation
 *   on [data-ending-style] also needs `display` and `overlay` transitions with
 *   transition-behavior: allow-discrete (the theme fades it so).
 *
 * Keyboard
 *   ArrowDown / ArrowUp on the trigger opens the content at the first / last item.
 *   Inside the content: ArrowDown / ArrowUp, Home / End move between items, and
 *   typing moves to the next item whose text starts with what was typed.
 *   Escape closes and returns focus to the trigger; tabbing out closes.
 *
 * Methods: show(), hide(), toggle()
 * Events
 *   ruter:open-change { open, reason }   before it opens or closes; cancelable.
 *     reason: trigger-press | list-navigation (arrow keys on the trigger) |
 *     item-press | escape-key | focus-out | outside-press | imperative-action |
 *     none. Not fired when the app sets `open`. The browser closes a popover
 *     on a click outside (and on Escape when focus is outside the menu) on its
 *     own, so those arrive with cancelable: false, as does closing by clicking
 *     a trigger that isn't a <button>.
 *   ruter:open-change-complete { open }   once the open or close animation ends
 *   ruter:dropdown-menu-toggle { open }, ruter:dropdown-menu-select { item }
 *
 * Without JavaScript the content stays hidden, so keep the same links reachable
 * elsewhere (e.g. a footer or a mobile menu).
 */
export class RuterDropdownMenu extends HTMLElement {
  #trigger = null
  // The box the content is placed against: the trigger's, but taken from a
  // <ruter-button> around it when there is one, since the button inside
  // shrinks while pressed and the content would shrink and slide with it.
  #anchor = null
  #content = null
  #uid = `ruter-dropdown-menu-${++counter}`
  #native = false
  #openAtPointerDown = null
  #reposition = () => this.#place()
  #observer = new MutationObserver(() => this.#sync())
  // The open state a toggle we asked for (or announced) is heading to: its
  // ruter:open-change has been sent already.
  #expected = null
  // Set while the app's own `open` writes the state: no ruter:open-change.
  #controlled = false
  #reflecting = false
  // Why the browser might be about to close it on its own (light dismiss, Escape).
  #dismissReason = null
  #animation = 0
  #typed = ""
  #typedTimer = 0
  // Elements given a role by #sync, so it can take it back.
  #roled = new Set()
  #setHasPopup = false

  static observedAttributes = ["open", "side", "align", "placement", "side-offset", "align-offset"]

  get trigger() {
    return this.#trigger
  }

  get content() {
    return this.#content
  }

  get open() {
    return !!this.#content?.matches(":popover-open")
  }

  set open(value) {
    this.toggleAttribute("open", !!value)
    // Also when the attribute already said so but the browser closed it meanwhile.
    if (this.#content) this.#setOpenControlled(!!value)
  }

  connectedCallback() {
    const startOpen = this.hasAttribute("open")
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
    const wrapper = this.#trigger.parentElement
    this.#anchor = wrapper?.localName === "ruter-button" && wrapper !== this ? wrapper : this.#trigger
    this.#setState(this.open)

    this.#applyOffsets()
    this.#setPlacement(this.side, this.align)
    this.#sync()
    this.#observer.observe(this, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["disabled", "aria-disabled", "href", "data-part"]
    })

    if (anchorSupported) {
      const anchor = `--${this.#uid}`
      this.#anchor.style.setProperty("anchor-name", anchor)
      this.#content.style.setProperty("position-anchor", anchor)
    }

    this.#content.addEventListener("beforetoggle", this.#onBeforeToggle)
    this.#content.addEventListener("toggle", this.#onToggle)
    this.#content.addEventListener("keydown", this.#onContentKeydown)
    this.#content.addEventListener("click", this.#onContentClick)
    this.#content.addEventListener("focusin", this.#onContentFocusIn)
    this.#content.addEventListener("focusout", this.#onContentFocusOut)
    this.#trigger.addEventListener("keydown", this.#onTriggerKeydown)
    this.#trigger.addEventListener("pointerdown", this.#onTriggerPointerDown)
    this.#trigger.addEventListener("click", this.#onTriggerClick)
    this.addEventListener("keydown", this.#onKeydown)
    this.addEventListener("focusout", this.#onFocusOut)

    if (startOpen) this.#setOpenControlled(true)
  }

  disconnectedCallback() {
    this.#content?.removeEventListener("beforetoggle", this.#onBeforeToggle)
    this.#content?.removeEventListener("toggle", this.#onToggle)
    this.#content?.removeEventListener("keydown", this.#onContentKeydown)
    this.#content?.removeEventListener("click", this.#onContentClick)
    this.#content?.removeEventListener("focusin", this.#onContentFocusIn)
    this.#content?.removeEventListener("focusout", this.#onContentFocusOut)
    this.#trigger?.removeEventListener("keydown", this.#onTriggerKeydown)
    this.#trigger?.removeEventListener("pointerdown", this.#onTriggerPointerDown)
    this.#trigger?.removeEventListener("click", this.#onTriggerClick)
    this.removeEventListener("keydown", this.#onKeydown)
    this.removeEventListener("focusout", this.#onFocusOut)
    this.#observer.disconnect()
    this.#watchDismiss(false)
    this.#stopTracking()
  }

  attributeChangedCallback(name) {
    if (!this.#content) return
    if (name === "open") {
      if (!this.#reflecting) this.#setOpenControlled(this.hasAttribute("open"))
      return
    }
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
    this.#request(true, "imperative-action")
  }

  hide() {
    this.#request(false, "imperative-action")
  }

  toggle() {
    this.#request(!this.open, "imperative-action")
  }

  // This menu's own items, not those of a menu nested in the content.
  #ownItems() {
    return [...this.#content.querySelectorAll('[data-part="item"]')].filter(
      (item) => item.closest("ruter-dropdown-menu") === this
    )
  }

  #items() {
    return this.#ownItems().filter((item) => !item.matches(DISABLED))
  }

  #itemOf(node) {
    const item = node instanceof Element ? node.closest('[data-part="item"]') : null
    return item && this.#content.contains(item) && item.closest("ruter-dropdown-menu") === this ? item : null
  }

  // Asks (ruter:open-change, cancelable) and, unless refused, opens or closes.
  #request(open, reason) {
    if (!this.#content || open === this.open) return false
    if (!this.#announce(open, reason, true)) return false
    // A listener may have opened or closed it itself.
    if (open === this.open) return true
    this.#expected = open
    try {
      open ? this.#content.showPopover() : this.#content.hidePopover()
    } finally {
      this.#expected = null
    }
    return open === this.open
  }

  // The app's own change through `open`: no ruter:open-change.
  #setOpenControlled(open) {
    if (open === this.open || !this.isConnected) return
    this.#controlled = true
    try {
      open ? this.#content.showPopover() : this.#content.hidePopover()
    } finally {
      this.#controlled = false
    }
  }

  #announce(open, reason, cancelable) {
    const event = new CustomEvent("ruter:open-change", {
      bubbles: true,
      cancelable,
      detail: { open, reason }
    })
    return this.dispatchEvent(event)
  }

  #setState(open) {
    this.dataset.state = open ? "open" : "closed"
    this.#trigger.setAttribute("aria-expanded", String(open))
    this.#trigger.toggleAttribute("data-popup-open", open)
    this.#content.toggleAttribute("data-open", open)
    this.#content.toggleAttribute("data-closed", !open)
    this.#reflecting = true
    this.toggleAttribute("open", open)
    this.#reflecting = false
    if (!open) for (const item of this.#ownItems()) item.removeAttribute("data-highlighted")
  }

  #setPlacement(side, align) {
    for (const el of [this, this.#content]) {
      el.dataset.side = side
      el.dataset.align = align
    }
  }

  // beforetoggle fires synchronously, so state is right straight after show()/hide().
  // It's also where toggles the browser starts on its own (popovertarget, light
  // dismiss, Escape) are announced: opening can still be refused, closing can't.
  #onBeforeToggle = (event) => {
    const open = event.newState === "open"
    if (this.#expected === open || this.#controlled) {
      this.#expected = null
    } else {
      const reason = open ? "none" : this.#dismissReason ?? "none"
      if (!this.#announce(open, reason, open) && open) {
        event.preventDefault()
        return
      }
    }
    this.#watchDismiss(open)
    this.#setState(open)
    this.#animate(open)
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

  // data-starting-style for the first frame of opening, so transitions run from
  // it; data-ending-style while closing, until the animations end. The browser
  // keeps a closed popover rendered only for allow-discrete display/overlay
  // transitions, so the theme animates with those.
  #animate(open) {
    const token = ++this.#animation
    const content = this.#content
    if (open) {
      const reversing = content.hasAttribute("data-ending-style")
      content.removeAttribute("data-ending-style")
      if (!reversing) content.setAttribute("data-starting-style", "")
    } else {
      content.removeAttribute("data-starting-style")
      content.setAttribute("data-ending-style", "")
    }
    requestAnimationFrame(() => {
      if (token !== this.#animation) return
      if (open) {
        // Style it once with the starting style, so the change from it transitions.
        void content.offsetWidth
        content.removeAttribute("data-starting-style")
      }
      // With reduced motion the theme still fades it, so wait for that too.
      const running = content
        .getAnimations({ subtree: true })
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => {}))
      Promise.all(running).then(() => {
        if (token !== this.#animation) return
        content.removeAttribute("data-ending-style")
        this.dispatchEvent(new CustomEvent("ruter:open-change-complete", { bubbles: true, detail: { open } }))
      })
    })
  }

  // While open, note what a pointer or Escape outside our handlers is doing, as
  // the browser may light-dismiss the content straight after (on pointerup).
  #watchDismiss(on) {
    const method = on ? "addEventListener" : "removeEventListener"
    document[method]("pointerdown", this.#noteDismiss, true)
    document[method]("pointerup", this.#noteDismiss, true)
    document[method]("keydown", this.#noteDismiss, true)
  }

  #noteDismiss = (event) => {
    let reason = null
    if (event.type === "keydown") reason = event.key === "Escape" ? "escape-key" : null
    else if (this.#trigger.contains(event.target)) reason = "trigger-press"
    else if (!this.#content.contains(event.target)) reason = "outside-press"
    this.#dismissReason = reason
    setTimeout(() => {
      if (this.#dismissReason === reason) this.#dismissReason = null
    })
  }

  #triggerDisabled() {
    return this.#trigger.matches(DISABLED)
  }

  // A pointerup outside the open content light-dismisses it before the click
  // lands, so remember whether it was open: a click on the trigger then closes it.
  #onTriggerPointerDown = () => {
    this.#openAtPointerDown = this.open
  }

  #onTriggerClick = (event) => {
    const wasOpen = this.#openAtPointerDown ?? this.open
    this.#openAtPointerDown = null
    // Cancelling the click also stops a button's popovertarget.
    if (this.#triggerDisabled()) return event.preventDefault()
    if (this.#native) {
      // The browser toggles it once the click is done; ask first.
      const open = !this.open
      if (!this.#announce(open, "trigger-press", true)) return event.preventDefault()
      this.#expected = open
      setTimeout(() => {
        if (this.#expected === open) this.#expected = null
      })
      return
    }
    event.preventDefault()
    this.#request(!wasOpen, "trigger-press")
  }

  #onTriggerKeydown = (event) => {
    if (this.#triggerDisabled()) {
      if (!this.#native && (event.key === "Enter" || event.key === " ")) event.preventDefault()
      return
    }
    if (!this.#native && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault()
      this.#request(!this.open, "trigger-press")
      return
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return
    event.preventDefault()
    if (!this.open && !this.#request(true, "list-navigation")) return
    const items = this.#items()
    ;(event.key === "ArrowDown" ? items[0] : items.at(-1))?.focus()
  }

  // Escape anywhere in the menu. Cancelling the keydown keeps the browser from
  // closing the popover itself, so the close can be announced and refused.
  // A nested menu handles its own first.
  #onKeydown = (event) => {
    if (event.key !== "Escape" || event.defaultPrevented || !this.open) return
    event.preventDefault()
    if (this.#request(false, "escape-key")) this.#trigger.focus()
  }

  #onContentKeydown = (event) => {
    if (event.defaultPrevented) return
    const items = this.#items()
    const index = items.indexOf(document.activeElement)
    let next = null
    if (event.key === "ArrowDown") next = items[(index + 1) % items.length]
    else if (event.key === "ArrowUp") next = items[(index - 1 + items.length) % items.length]
    else if (event.key === "Home") next = items[0]
    else if (event.key === "End") next = items.at(-1)
    else return this.#typeahead(event, items, index)
    if (next) {
      event.preventDefault()
      next.focus()
    }
  }

  // As Base UI's Menu: printable keys build a string (reset after a pause) and
  // focus moves to the next item whose text starts with it. Pressing the same
  // letter again moves on to the next item with that letter.
  #typeahead(event, items, index) {
    const { key } = event
    if (key.length !== 1 || event.ctrlKey || event.metaKey || event.altKey) return
    if (event.target.closest?.("input, textarea, select, [contenteditable]:not([contenteditable=false])")) return
    // Space types only mid-word; otherwise it presses the item.
    if (key === " " && !this.#typed) return
    event.preventDefault()
    const char = key.toLowerCase()
    this.#typed = this.#typed === char ? char : this.#typed + char
    clearTimeout(this.#typedTimer)
    this.#typedTimer = setTimeout(() => (this.#typed = ""), TYPEAHEAD_MS)

    const start = this.#typed.length === 1 ? index + 1 : Math.max(index, 0)
    const ordered = [...items.slice(start), ...items.slice(0, start)]
    const label = (item) => (item.dataset.label ?? item.textContent).replace(/\s+/g, " ").trim().toLowerCase()
    ordered.find((item) => label(item).startsWith(this.#typed))?.focus()
  }

  #onContentClick = (event) => {
    const item = this.#itemOf(event.target)
    if (!item) return
    if (item.matches("[aria-disabled=true]")) {
      event.preventDefault()
      return
    }
    this.dispatchEvent(new CustomEvent("ruter:dropdown-menu-select", { bubbles: true, detail: { item } }))
    if (item.dataset.closeOnClick !== "false") this.#request(false, "item-press")
  }

  // Focus is the highlight: data-highlighted mirrors it for styling.
  #onContentFocusIn = (event) => {
    const item = this.#itemOf(event.target)
    if (!item) return
    for (const other of this.#ownItems()) other.toggleAttribute("data-highlighted", other === item)
  }

  #onContentFocusOut = (event) => {
    const item = this.#itemOf(event.target)
    if (item && item !== this.#itemOf(event.relatedTarget)) item.removeAttribute("data-highlighted")
  }

  // A press outside moves focus first; the light dismiss that follows on
  // pointerup closes it then, as an outside-press.
  #onFocusOut = (event) => {
    if (this.#dismissReason === "outside-press") return
    if (this.open && event.relatedTarget && !this.contains(event.relatedTarget)) this.#request(false, "focus-out")
  }

  // Attributes that follow the markup: data-disabled, and menu roles when no
  // item is a link (an ARIA menu of actions rather than disclosure navigation).
  #sync() {
    if (!this.#content) return
    const items = this.#ownItems()
    for (const item of items) item.toggleAttribute("data-disabled", item.matches(DISABLED))
    this.#trigger.toggleAttribute("data-disabled", this.#triggerDisabled())

    const menu = items.length > 0 && !items.some((item) => item.matches("a[href]") || item.querySelector("a[href]"))
    const separators = [...this.#content.querySelectorAll('[data-part="separator"]')].filter(
      (el) => el.closest("ruter-dropdown-menu") === this
    )
    const wanted = menu
      ? new Map([[this.#content, "menu"], ...items.map((el) => [el, "menuitem"]), ...separators.map((el) => [el, "separator"])])
      : new Map()
    for (const el of this.#roled) {
      if (wanted.has(el) && el.isConnected) continue
      el.removeAttribute("role")
      this.#roled.delete(el)
    }
    for (const [el, role] of wanted) {
      if (this.#roled.has(el) || el.hasAttribute("role")) continue
      el.setAttribute("role", role)
      this.#roled.add(el)
    }
    if (menu && !this.#trigger.hasAttribute("aria-haspopup")) {
      this.#trigger.setAttribute("aria-haspopup", "menu")
      this.#setHasPopup = true
    } else if (!menu && this.#setHasPopup) {
      this.#trigger.removeAttribute("aria-haspopup")
      this.#setHasPopup = false
    }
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
    const t = this.#anchor.getBoundingClientRect()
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
    const t = this.#anchor.getBoundingClientRect()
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
