import { getMaplibre } from "../maplibre.js"
import { RuterMapControl } from "./ruter-map-control.js"

const LABELS = {
  find: { da: "Vis min position", en: "Show my location", de: "Meinen Standort anzeigen" },
  unavailable: { da: "Din position er ikke tilgængelig", en: "Your location is not available", de: "Dein Standort ist nicht verfügbar" }
}

// MapLibre's tile size: metres per pixel at zoom z is EARTH / (TILE * 2^z) at the equator.
const EARTH_CIRCUMFERENCE = 40075016.686
const TILE_SIZE = 512

/**
 * <ruter-map-geolocate> — shows the user's position and follows it.
 *
 * The first click asks for the position, flies there (zooming in to `zoom`,
 * never out) and keeps the map centred on it as it changes. Moving the map
 * yourself stops the following but keeps the position on the map; a click
 * follows it again. A click while following turns it all off.
 *
 * The position is a dot with a circle for its accuracy, as MapLibre markers
 * inside the map:
 *   <div data-part="user-location">   <div data-part="accuracy">
 * sized and coloured by the theme (the accuracy circle's size is set inline).
 *
 * Attributes
 *   zoom   zoom to fly to on the first position   default 15
 *   label  overrides the label (default by lang: "Vis min position" / "Show my location")
 *
 * Parts: button (aria-pressed while on), icon (locate, locate-fixed, locate-off)
 * State: data-state="off|locating|active|background|error|unavailable";
 *        data-pressed as aria-pressed (locating, active, background); data-disabled
 *   locating    waiting for the first position
 *   active      showing and following the position
 *   background  showing it, not following (the user moved the map)
 *   error       the position couldn't be found (a click tries again)
 *   unavailable no geolocation, or the user denied it: the button is disabled
 * Events: ruter:geolocate { longitude, latitude, accuracy, timestamp } on each position,
 *         ruter:geolocate-error { code, message },
 *         ruter:pressed-change { pressed, reason } before a click ("trigger-press")
 *         or .trigger() ("imperative-action") turns it on (pressed: true; off or
 *         error to locating) or off (pressed: false); cancelable: preventDefault()
 *         keeps it as it is. A click that follows the position again (background
 *         to active) stays pressed, so it fires none; nor do the changes the
 *         browser makes (an error, a denial).
 * Methods: .trigger() does what a click does
 *
 * No `pressed` attribute: its state is more than on and off, and asking for
 * the position on page load, without a click, is what browsers discourage.
 */
export class RuterMapGeolocate extends RuterMapControl {
  static properties = {
    zoom: { type: Number }
  }

  #state = "off"
  #watchId = null
  #position = null
  #dot = null
  #circle = null

  constructor() {
    super()
    this.zoom = 15
  }

  get state() {
    return this.#state
  }

  connectedCallback() {
    super.connectedCallback()
    if (!("geolocation" in navigator)) this.#setState("unavailable")
    navigator.permissions
      ?.query({ name: "geolocation" })
      .then((status) => {
        const sync = () => {
          if (status.state === "denied") this.#stop("unavailable")
          else if (this.#state === "unavailable" && "geolocation" in navigator) this.#setState("off")
        }
        sync()
        status.onchange = sync
      })
      .catch(() => {})
  }

  mapConnected() {
    // Our own camera moves carry { ruterGeolocate: true }; any other move stops the following.
    this.listen("movestart", (event) => {
      if (this.#state === "active" && !event.ruterGeolocate) this.#setState("background")
    })
    this.listen("zoom", () => this.#sizeCircle())
  }

  mapDisconnected() {
    this.#stop(this.#state === "unavailable" ? "unavailable" : "off")
  }

  disconnectedCallback() {
    super.disconnectedCallback()
    this.#stop(this.#state === "unavailable" ? "unavailable" : "off")
  }

  trigger() {
    this.#trigger("imperative-action")
  }

  #trigger(reason) {
    switch (this.#state) {
      case "off":
      case "error":
        if (this.map && this.requestPressed(true, reason)) this.#start()
        return
      case "background":
        this.#setState("active")
        return this.#follow(false)
      case "locating":
      case "active":
        if (this.requestPressed(false, reason)) this.#stop("off")
    }
  }

  render() {
    const state = this.#state
    const unavailable = state === "unavailable"
    this.setState(state)
    return this.renderButton({
      icon: unavailable ? "locate-off" : state === "active" || state === "background" ? "locate-fixed" : "locate",
      label: this.text(unavailable ? LABELS.unavailable : LABELS.find),
      pressed: state === "locating" || state === "active" || state === "background",
      disabled: unavailable || !this.map,
      onClick: () => this.#trigger("trigger-press")
    })
  }

  #setState(state) {
    this.#state = state
    this.requestUpdate()
  }

  #start() {
    if (!this.map) return
    this.#setState("locating")
    this.#watchId = navigator.geolocation.watchPosition(this.#onPosition, this.#onError, {
      enableHighAccuracy: true,
      timeout: 6000
    })
  }

  #stop(state) {
    if (this.#watchId !== null) navigator.geolocation.clearWatch(this.#watchId)
    this.#watchId = null
    this.#position = null
    this.#dot?.remove()
    this.#circle?.remove()
    this.#dot = this.#circle = null
    this.#setState(state)
  }

  #onPosition = (position) => {
    if (!this.map) return
    const first = this.#state === "locating"
    this.#position = position
    this.#draw()
    if (first) this.#setState("active")
    if (this.#state === "active") this.#follow(first)
    const { longitude, latitude, accuracy } = position.coords
    this.dispatchEvent(
      new CustomEvent("ruter:geolocate", {
        bubbles: true,
        detail: { longitude, latitude, accuracy, timestamp: position.timestamp }
      })
    )
  }

  #onError = (error) => {
    if (error.code === error.PERMISSION_DENIED) this.#stop("unavailable")
    // A timeout while following keeps the last position; with none yet, give up
    else if (!this.#position) this.#stop("error")
    this.dispatchEvent(
      new CustomEvent("ruter:geolocate-error", { bubbles: true, detail: { code: error.code, message: error.message } })
    )
  }

  #follow(first) {
    const map = this.map
    if (!map || !this.#position) return
    const { longitude, latitude } = this.#position.coords
    const camera = { center: [longitude, latitude] }
    if (first) camera.zoom = Math.max(map.getZoom(), this.zoom)
    map.easeTo(camera, { ruterGeolocate: true })
  }

  #draw() {
    const maplibregl = getMaplibre()
    const { longitude, latitude } = this.#position.coords
    if (!this.#dot) {
      // The circle first, so the dot sits on top of it
      this.#circle = new maplibregl.Marker({ element: part("accuracy"), pitchAlignment: "map" })
      this.#dot = new maplibregl.Marker({ element: part("user-location") })
      this.#circle.setLngLat([longitude, latitude]).addTo(this.map)
      this.#dot.setLngLat([longitude, latitude]).addTo(this.map)
    }
    this.#circle.setLngLat([longitude, latitude])
    this.#dot.setLngLat([longitude, latitude])
    this.#sizeCircle()
  }

  #sizeCircle() {
    if (!this.#circle || !this.#position) return
    const { latitude, accuracy } = this.#position.coords
    const metresPerPixel = (EARTH_CIRCUMFERENCE * Math.cos((latitude * Math.PI) / 180)) / (TILE_SIZE * 2 ** this.map.getZoom())
    const size = `${Math.round((2 * accuracy) / metresPerPixel)}px`
    const el = this.#circle.getElement()
    el.style.width = el.style.height = size
  }
}

function part(name) {
  const el = document.createElement("div")
  el.dataset.part = name
  return el
}
