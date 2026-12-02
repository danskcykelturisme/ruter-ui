import { RuterMapControl } from "./ruter-map-control.js"

const LABELS = {
  enter: { da: "Fuld skærm", en: "Enter fullscreen", de: "Vollbild" },
  exit: { da: "Afslut fuld skærm", en: "Exit fullscreen", de: "Vollbild beenden" }
}

/**
 * <ruter-map-fullscreen> — takes the <ruter-map> to full screen and back.
 * Where the browser can't put an element in full screen (iPhone Safari), or
 * won't (no user gesture), the map covers the window instead:
 * data-fullscreen="pseudo", which Escape and the button leave.
 *
 * A toggle, as Base UI's: `pressed` is the state, and follows it however it
 * changes (the button, Escape, the browser's own exit). Set by the app it
 * applies without an event. Browsers only grant real full screen in answer
 * to a user gesture, so:
 *   - written in the markup (<ruter-map-fullscreen pressed>), the map starts
 *     covering the window (pseudo), without asking the browser at all: on page
 *     load it would refuse, after a flash of the page;
 *   - set later, the control asks for real full screen and falls back to
 *     pseudo when refused (as from a timer).
 *
 * Attributes
 *   pressed  (reflected) on: the map is in full screen (native or pseudo)
 *   label    overrides both labels (default by lang: "Fuld skærm" / "Afslut fuld skærm")
 *
 * Parts: button, icon (maximize / minimize). No aria-pressed: the label says
 *        which way the button goes.
 * State: data-state="on|off", data-pressed while on, data-disabled;
 *        on the map, data-fullscreen="native|pseudo" while in full screen
 * Events: ruter:pressed-change { pressed, reason } before a click
 *         ("trigger-press") or .toggle() ("imperative-action") changes it;
 *         cancelable: preventDefault() leaves the map as it is.
 *         ruter:map-fullscreen-change { fullscreen }, from the map, after every change
 * Methods: .toggle()
 */
export class RuterMapFullscreen extends RuterMapControl {
  static properties = {
    pressed: { type: Boolean, reflect: true }
  }

  #pseudo = false
  // Until the control has found its map, `pressed` is the initial state
  #started = false
  // A request to the browser, to enter or leave, under way
  #pending = false

  constructor() {
    super()
    this.pressed = false
  }

  async connectedCallback() {
    const found = super.connectedCallback()
    document.addEventListener("fullscreenchange", this.#onFullscreenChange)
    await found
    if (!this.isConnected || this.#started || !this.mapElement) return
    this.#started = true
    if (this.pressed && !this.active) this.#setPseudo(true)
  }

  disconnectedCallback() {
    if (this.#pseudo) this.#setPseudo(false)
    super.disconnectedCallback()
    document.removeEventListener("fullscreenchange", this.#onFullscreenChange)
    this.#started = false
  }

  get active() {
    const target = this.mapElement
    return !!target && (this.#pseudo || document.fullscreenElement === target)
  }

  updated(changed) {
    if (changed.has("pressed") && this.#started) this.#sync()
  }

  toggle() {
    this.#toggle("imperative-action")
  }

  render() {
    const active = this.active
    this.setState(active ? "on" : "off")
    return this.renderButton({
      icon: active ? "minimize" : "maximize",
      label: this.text(active ? LABELS.exit : LABELS.enter),
      dataPressed: active,
      onClick: () => this.#toggle("trigger-press")
    })
  }

  #toggle(reason) {
    if (!this.mapElement) return
    const pressed = !this.active
    if (!this.requestPressed(pressed, reason)) return
    this.pressed = pressed
    // Now, not on the next update: the browser grants full screen only while the click is fresh
    this.#sync()
  }

  // Full screen follows `pressed`
  #sync() {
    const target = this.mapElement
    if (!target || this.#pending || this.pressed === this.active) return
    if (!this.pressed) {
      if (this.#pseudo) this.#setPseudo(false)
      else if (document.fullscreenElement === target) this.#ask(document.exitFullscreen())
    } else if (document.fullscreenEnabled && target.requestFullscreen) {
      this.#ask(target.requestFullscreen(), () => {
        if (this.pressed && !this.active) this.#setPseudo(true)
      })
    } else this.#setPseudo(true)
  }

  #ask(request, refused = () => {}) {
    this.#pending = true
    request
      .catch(refused)
      .finally(() => {
        this.#pending = false
        // `pressed` may have changed while the browser was busy
        this.#sync()
      })
  }

  #onFullscreenChange = () => {
    const target = this.mapElement
    if (!target) return
    const native = document.fullscreenElement === target
    const was = target.dataset.fullscreen === "native"
    // Another fullscreen button on the same map got there first
    if (native === was) return this.#follow()
    if (native) target.dataset.fullscreen = "native"
    else delete target.dataset.fullscreen
    this.#changed(native)
  }

  #setPseudo(on) {
    const target = this.mapElement
    this.#pseudo = on
    if (on) {
      target.dataset.fullscreen = "pseudo"
      document.addEventListener("keydown", this.#onKeydown)
    } else {
      if (target?.dataset.fullscreen === "pseudo") delete target.dataset.fullscreen
      document.removeEventListener("keydown", this.#onKeydown)
    }
    this.#changed(on)
  }

  #onKeydown = (event) => {
    if (event.key === "Escape") this.#setPseudo(false)
  }

  // `pressed` follows the state, however it changed
  #follow() {
    if (this.pressed !== this.active) this.pressed = this.active
    this.requestUpdate()
  }

  #changed(fullscreen) {
    this.#follow()
    this.map?.resize()
    this.mapElement?.dispatchEvent(new CustomEvent("ruter:map-fullscreen-change", { bubbles: true, detail: { fullscreen } }))
  }
}
