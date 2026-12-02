// An item that's on, whatever kind it is: what the theme fills.
const SELECTED =
  '[aria-current]:not([aria-current="false"]), [aria-pressed="true"], [aria-selected="true"], [data-state="on"], :has(> input:checked)'

/**
 * <ruter-toggle-group> — a set of options in one track. The theme styles it
 * without JavaScript, whatever the items are (links, toggle buttons, labelled
 * radios, one form per option). When every item is a <button> outside a form,
 * with no role other than `button`, the element adds the behaviour of Base UI's ToggleGroup: pressing, one
 * pressed at a time unless `multiple`, and arrow-key focus between items.
 *
 *   <ruter-toggle-group aria-label="Sprog" value="da">
 *     <button type="button" data-part="item" value="da">DA</button>
 *     <button type="button" data-part="item" value="en">EN</button>
 *     <button type="button" data-part="item" value="de">DE</button>
 *   </ruter-toggle-group>
 *
 * With links, radios, forms or tabs (role="tab", selected with aria-selected)
 * as items it leaves them alone: their own state is the state, as before.
 *
 * Whatever the items, when exactly one is on (and the group isn't `multiple`)
 * the theme's highlight slides to it when another comes on, rather than
 * jumping: the element places one highlight on the track under that item
 * (data-indicator, and internal --_ruter-toggle-group-indicator-* properties).
 * Without JavaScript, or with several on, each one is filled on its own.
 *
 * Attributes
 *   value        space-separated values of the pressed items (reflects .value).
 *                Absent: read once from the items' aria-pressed="true", so
 *                server-rendered state wins; value="" means none is pressed.
 *                An item's value is its `value` attribute, else data-value,
 *                else its position ("0", "1", …)
 *   multiple     items press independently. Without it pressing one unpresses
 *                the others, and pressing the pressed one unpresses it, leaving
 *                none pressed (as Base UI does)
 *   orientation  horizontal | vertical (default horizontal): the arrow keys
 *                and the layout
 *   disabled     the whole group ignores input
 *   loop-focus   arrow keys wrap from the last item to the first (default on);
 *                loop-focus="false" stops at the ends
 *
 * State attributes
 *   on the root: data-orientation, data-multiple, data-disabled (with button
 *                items); data-indicator while the highlight is drawn on the track
 *   on items:    aria-pressed (the primary hook) and data-pressed mirroring it,
 *                data-disabled on disabled items (disabled, aria-disabled="true",
 *                or in a disabled group)
 *
 * Behaviour
 *   A click (or Enter / Space, natively) on an enabled item fires
 *   ruter:value-change, then presses or unpresses it. Writing `value` (the
 *   attribute or the property), or aria-pressed on an item, is the app's own
 *   change and fires nothing. One item is in the tab order (the last focused,
 *   else the pressed one, else the first enabled); the arrow keys of the
 *   orientation, Home and End move focus between enabled items without
 *   pressing them. The root gets role="group" unless it has a role.
 *
 * Events
 *   ruter:value-change { value, reason: "trigger-press" }  cancelable, fired
 *   before the change; preventDefault() keeps the value as it is
 */
export class RuterToggleGroup extends HTMLElement {
  static observedAttributes = ["value", "multiple", "orientation", "disabled", "loop-focus"]

  #value = []
  #seeded = false // the value has been taken from the `value` attribute or the items
  #tabStop = null
  #ownRole = false
  #ownDisabled = new WeakSet() // items this element set aria-disabled on
  #observer = new MutationObserver((records) => this.#onMutation(records))
  #resizes = new ResizeObserver(() => this.#indicate(false))
  #indicated = null // the item the highlight is under
  #placed = {} // and where, in px

  constructor() {
    super()
    this.addEventListener("click", (event) => this.#onClick(event))
    // A radio or checkbox item changes without an attribute changing
    this.addEventListener("change", () => this.#indicate(true))
    this.addEventListener("keydown", (event) => this.#onKeyDown(event))
    this.addEventListener("focusin", (event) => this.#onFocusIn(event))
  }

  get value() {
    return [...this.#value]
  }

  set value(value) {
    const list = Array.isArray(value) ? value : String(value ?? "").split(/\s+/)
    this.setAttribute("value", list.map(String).filter(Boolean).join(" "))
  }

  get multiple() {
    return this.hasAttribute("multiple")
  }

  set multiple(on) {
    this.toggleAttribute("multiple", Boolean(on))
  }

  get disabled() {
    return this.hasAttribute("disabled")
  }

  set disabled(on) {
    this.toggleAttribute("disabled", Boolean(on))
  }

  get orientation() {
    return this.getAttribute("orientation") === "vertical" ? "vertical" : "horizontal"
  }

  set orientation(value) {
    this.setAttribute("orientation", value)
  }

  get loopFocus() {
    return this.getAttribute("loop-focus") !== "false"
  }

  set loopFocus(on) {
    if (on) this.removeAttribute("loop-focus")
    else this.setAttribute("loop-focus", "false")
  }

  // Every item of this group (a nested group's items belong to that one).
  get items() {
    return [...this.querySelectorAll('[data-part="item"]')].filter(
      (item) => item.parentElement?.closest("ruter-toggle-group") === this
    )
  }

  connectedCallback() {
    this.#observer.observe(this, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["aria-pressed", "aria-disabled", "disabled", "value", "data-value", "aria-selected", "aria-current", "data-state"]
    })
    this.#sync()
    this.#observeSizes()
    this.#indicate(false)
  }

  disconnectedCallback() {
    this.#observer.disconnect()
    this.#resizes.disconnect()
    this.#indicated = null
  }

  attributeChangedCallback(name) {
    if (name === "value") {
      const raw = this.getAttribute("value")
      if (raw !== null) {
        this.#value = this.#single(raw.split(/\s+/).filter(Boolean))
        this.#seeded = true
      }
    } else if (name === "multiple") {
      this.#value = this.#single(this.#value)
    }
    if (!this.isConnected) return
    this.#sync()
    this.#indicate(true)
  }

  // The items this element drives: all of them, when every one is a toggle
  // button, i.e. a <button> outside a form whose role, if it has one, is button.
  // Otherwise none, and the group is left as it is: a tab, say, is a <button>
  // but is selected with aria-selected, and aria-pressed has no place on it.
  #buttons() {
    const items = this.items
    if (!items.length || !items.every(isToggleButton)) return []
    return items
  }

  #valueOf(item, index) {
    return item.getAttribute("value") ?? item.dataset.value ?? String(index)
  }

  #single(list) {
    return this.multiple ? list : list.slice(0, 1)
  }

  #isDisabled(item) {
    return this.disabled || item.disabled || (item.getAttribute("aria-disabled") === "true" && !this.#ownDisabled.has(item))
  }

  #pressedInItems(buttons) {
    return buttons.filter((item) => item.getAttribute("aria-pressed") === "true").map((item) => this.#valueOf(item, buttons.indexOf(item)))
  }

  #onMutation(records) {
    this.#takeItemState(records)
    if (records.some((r) => r.type === "childList")) this.#observeSizes()
    this.#indicate(true)
  }

  // The app wrote aria-pressed on an item, or (with no `value` attribute)
  // rendered new items: take the items' state as the value.
  #takeItemState(records) {
    const buttons = this.#buttons()
    const wrotePressed = records.some((r) => r.type === "attributes" && r.attributeName === "aria-pressed")
    const newItems = !this.hasAttribute("value") && records.some((r) => r.type === "childList")
    if (buttons.length && this.#seeded && (wrotePressed || newItems)) {
      const pressed = this.#pressedInItems(buttons)
      const known = new Set(buttons.map((item, i) => this.#valueOf(item, i)))
      const current = this.#value.filter((value) => known.has(value))
      if (pressed.join(" ") !== current.join(" ")) {
        // Keep values that have no item (yet); replace the rest with what the items say.
        this.#commit([...this.#value.filter((value) => !known.has(value)), ...pressed])
        return
      }
    }
    this.#sync()
  }

  #observeSizes() {
    this.#resizes.disconnect()
    this.#resizes.observe(this)
    for (const item of this.items) this.#resizes.observe(item)
  }

  // Places the highlight under the one item that's on, sliding it there from
  // the item it was under if `slide`; otherwise (first placed, resized) at once.
  // offset* leave out a pressed item's scale.
  #indicate(slide) {
    const on = this.multiple ? [] : this.items.filter((item) => item.matches(SELECTED))
    const item = on.length === 1 && on[0].offsetParent === this ? on[0] : null
    if (!item) {
      this.#indicated = null
      setData(this, "indicator", null)
      return
    }
    const place = { x: item.offsetLeft, y: item.offsetTop, width: item.offsetWidth, height: item.offsetHeight }
    // Already there (or on its way): leave a slide under way alone
    if (item === this.#indicated && Object.keys(place).every((key) => place[key] === this.#placed[key])) return
    slide &&= !!this.#indicated && this.#indicated !== item
    this.#indicated = item
    this.#placed = place
    if (!slide) this.style.setProperty("--_ruter-toggle-group-indicator-transition", "none")
    for (const [key, px] of Object.entries(place)) this.style.setProperty(`--_ruter-toggle-group-indicator-${key}`, `${px}px`)
    setData(this, "indicator", "")
    if (!slide) {
      getComputedStyle(this, "::before").translate // placed now, untransitioned
      this.style.removeProperty("--_ruter-toggle-group-indicator-transition")
    }
  }

  #commit(value) {
    this.#value = this.#single(value)
    this.#seeded = true
    // Reflect; attributeChangedCallback then syncs the items.
    const raw = this.#value.join(" ")
    if (this.getAttribute("value") !== raw) this.setAttribute("value", raw)
    else this.#sync()
  }

  #sync() {
    const buttons = this.#buttons()
    if (!buttons.length) {
      this.#release()
      return
    }
    if (!this.#seeded) {
      this.#value = this.#single(this.#pressedInItems(buttons))
      this.#seeded = true
    }

    if (!this.hasAttribute("role")) {
      this.setAttribute("role", "group")
      this.#ownRole = true
    }
    setData(this, "orientation", this.orientation)
    setData(this, "multiple", this.multiple ? "" : null)
    setData(this, "disabled", this.disabled ? "" : null)

    buttons.forEach((item, index) => {
      const pressed = this.#value.includes(this.#valueOf(item, index))
      setAttr(item, "aria-pressed", String(pressed))
      setData(item, "pressed", pressed ? "" : null)

      // A disabled group marks its items aria-disabled; undo only what it set.
      if (this.disabled && !item.disabled && item.getAttribute("aria-disabled") !== "true") {
        item.setAttribute("aria-disabled", "true")
        this.#ownDisabled.add(item)
      } else if (!this.disabled && this.#ownDisabled.has(item)) {
        this.#ownDisabled.delete(item)
        if (item.getAttribute("aria-disabled") === "true") item.removeAttribute("aria-disabled")
      }
      setData(item, "disabled", this.#isDisabled(item) ? "" : null)
    })

    const stop = this.#currentTabStop(buttons)
    for (const item of buttons) setAttr(item, "tabindex", item === stop ? "0" : "-1")
  }

  // Back to CSS only: the items are no longer all buttons.
  #release() {
    if (this.#ownRole) {
      this.removeAttribute("role")
      this.#ownRole = false
    }
    for (const name of ["orientation", "multiple", "disabled"]) setData(this, name, null)
  }

  #enabled(buttons) {
    return buttons.filter((item) => !this.#isDisabled(item))
  }

  #currentTabStop(buttons) {
    const enabled = this.#enabled(buttons)
    if (enabled.includes(this.#tabStop)) return this.#tabStop
    return enabled.find((item) => item.getAttribute("aria-pressed") === "true") ?? enabled[0] ?? null
  }

  #itemFrom(event, buttons) {
    const item = event.target.closest?.('[data-part="item"]')
    return buttons.includes(item) ? item : null
  }

  #onClick(event) {
    const buttons = this.#buttons()
    const item = this.#itemFrom(event, buttons)
    if (!item || this.#isDisabled(item)) return

    const value = this.#valueOf(item, buttons.indexOf(item))
    const pressed = this.#value.includes(value)
    let next
    if (this.multiple) {
      const order = buttons.map((b, i) => this.#valueOf(b, i))
      next = pressed
        ? this.#value.filter((v) => v !== value)
        : [...this.#value, value].sort((a, b) => rank(order, a) - rank(order, b))
    } else {
      next = pressed ? [] : [value]
    }

    const change = new CustomEvent("ruter:value-change", {
      bubbles: true,
      cancelable: true,
      detail: { value: [...next], reason: "trigger-press" }
    })
    if (!this.dispatchEvent(change)) return
    this.#commit(next)
  }

  #onFocusIn(event) {
    const buttons = this.#buttons()
    const item = this.#itemFrom(event, buttons)
    if (!item || this.#isDisabled(item)) return
    this.#tabStop = item
    for (const b of buttons) setAttr(b, "tabindex", b === item ? "0" : "-1")
  }

  #onKeyDown(event) {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const buttons = this.#buttons()
    const item = this.#itemFrom(event, buttons)
    if (!item) return
    const enabled = this.#enabled(buttons)
    if (!enabled.length) return

    const vertical = this.orientation === "vertical"
    const rtl = getComputedStyle(this).direction === "rtl"
    const keys = vertical
      ? { ArrowUp: -1, ArrowDown: 1 }
      : { ArrowLeft: rtl ? 1 : -1, ArrowRight: rtl ? -1 : 1 }

    let target
    if (event.key === "Home") target = enabled[0]
    else if (event.key === "End") target = enabled.at(-1)
    else if (event.key in keys) {
      const step = keys[event.key]
      // From a disabled item (focused by the app), start from its place in the list.
      let index = enabled.indexOf(item)
      if (index === -1) {
        const position = buttons.indexOf(item)
        const before = enabled.filter((b) => buttons.indexOf(b) < position).length
        index = step > 0 ? before - 1 : before
      }
      let next = index + step
      if (next < 0 || next >= enabled.length) {
        if (!this.loopFocus) {
          event.preventDefault()
          return
        }
        next = (next + enabled.length) % enabled.length
      }
      target = enabled[next]
    } else return

    event.preventDefault()
    target.focus()
  }
}

function rank(order, value) {
  const index = order.indexOf(value)
  return index === -1 ? order.length : index
}

function setAttr(el, name, value) {
  if (value === null) {
    if (el.hasAttribute(name)) el.removeAttribute(name)
  } else if (el.getAttribute(name) !== value) {
    el.setAttribute(name, value)
  }
}

function setData(el, name, value) {
  setAttr(el, `data-${name}`, value)
}

function isToggleButton(item) {
  const role = item.getAttribute("role")
  return item.localName === "button" && !item.form && (role === null || role === "button")
}
