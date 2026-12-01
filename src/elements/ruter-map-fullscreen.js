import { RuterMapControl } from "./ruter-map-control.js"

const LABELS = {
  enter: { da: "Fuld skærm", en: "Enter fullscreen", de: "Vollbild" },
  exit: { da: "Afslut fuld skærm", en: "Exit fullscreen", de: "Vollbild beenden" }
}

/**
 * <ruter-map-fullscreen> — takes the <ruter-map> to full screen and back.
 * Where the browser can't put an element in full screen (iPhone Safari), the
 * map covers the window instead: data-fullscreen="pseudo", which Escape and
 * the button leave.
 *
 * Attributes: label (overrides both labels; default by lang: "Fuld skærm" / "Afslut fuld skærm")
 * Parts: button, icon (maximize / minimize)
 * State: data-state="on|off"; on the map, data-fullscreen="native|pseudo" while in full screen
 * Events: ruter:map-fullscreen-change { fullscreen }, from the map
 * Methods: .toggle()
 */
export class RuterMapFullscreen extends RuterMapControl {
  #pseudo = false

  connectedCallback() {
    super.connectedCallback()
    document.addEventListener("fullscreenchange", this.#onFullscreenChange)
  }

  disconnectedCallback() {
    if (this.#pseudo) this.#setPseudo(false)
    super.disconnectedCallback()
    document.removeEventListener("fullscreenchange", this.#onFullscreenChange)
  }

  get active() {
    const target = this.mapElement
    return !!target && (this.#pseudo || document.fullscreenElement === target)
  }

  toggle() {
    const target = this.mapElement
    if (!target) return
    if (this.#pseudo) this.#setPseudo(false)
    else if (document.fullscreenElement === target) document.exitFullscreen()
    else if (document.fullscreenEnabled && target.requestFullscreen) {
      target.requestFullscreen().catch(() => this.#setPseudo(true))
    } else this.#setPseudo(true)
  }

  render() {
    const active = this.active
    this.setState(active ? "on" : "off")
    return this.renderButton({
      icon: active ? "minimize" : "maximize",
      label: this.text(active ? LABELS.exit : LABELS.enter),
      onClick: () => this.toggle()
    })
  }

  #onFullscreenChange = () => {
    const target = this.mapElement
    if (!target) return
    const native = document.fullscreenElement === target
    const was = target.dataset.fullscreen === "native"
    // Another fullscreen button on the same map got there first
    if (native === was) return this.requestUpdate()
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

  #changed(fullscreen) {
    this.requestUpdate()
    this.map?.resize()
    this.mapElement?.dispatchEvent(new CustomEvent("ruter:map-fullscreen-change", { bubbles: true, detail: { fullscreen } }))
  }
}
