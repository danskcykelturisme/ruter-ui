import { test } from "node:test"
import assert from "node:assert/strict"
import {
  entries,
  getScale,
  modeProperty,
  normalizeLang,
  suitabilityColorExpression,
  suitabilityKeyExpression,
  t,
  taxonomy,
  trafficWidthExpression
} from "../../src/taxonomy.js"

test("normalizeLang keeps the primary subtag and defaults to da", () => {
  assert.equal(normalizeLang("en-GB"), "en")
  assert.equal(normalizeLang("DE_at"), "de")
  assert.equal(normalizeLang(""), "da")
  assert.equal(normalizeLang(undefined), "da")
})

test("t picks the language, then English, then any label", () => {
  const labels = { da: "Dejligt", en: "Lovely" }
  assert.equal(t(labels, "da-DK"), "Dejligt")
  assert.equal(t(labels, "de"), "Lovely")
  assert.equal(t({ de: "Herrlich" }, "fr"), "Herrlich")
  assert.equal(t(undefined, "da"), "")
})

test("every scale entry has a unique key and da/en/de labels", () => {
  for (const name of Object.keys(taxonomy.scales)) {
    const scale = getScale(name)
    const all = [...entries(name), ...(scale.missing ? [scale.missing] : [])]
    assert.ok(all.length > 0, `${name} has entries`)
    assert.equal(new Set(all.map((e) => e.key)).size, all.length, `${name} keys are unique`)
    for (const entry of all) {
      for (const lang of ["da", "en", "de"]) assert.ok(entry.label?.[lang], `${name}.${entry.key} has a ${lang} label`)
    }
  }
})

test("getScale throws on an unknown scale", () => {
  assert.throws(() => getScale("nope"), /unknown taxonomy scale "nope"/)
})

test("modeProperty maps modes to tile properties and passes anything else through", () => {
  assert.equal(modeProperty("cycling"), taxonomy.modes.cycling.property)
  assert.equal(modeProperty("hiking"), taxonomy.modes.hiking.property)
  assert.equal(modeProperty("some_property"), "some_property")
})

test("suitabilityKeyExpression steps from the missing key through every step", () => {
  const scale = getScale("suitability")
  const expr = suitabilityKeyExpression("cykelvenlighed")
  assert.deepEqual(expr.slice(0, 3), ["step", ["coalesce", ["get", "cykelvenlighed"], 0], scale.missing.key])
  assert.deepEqual(
    expr.slice(3),
    scale.steps.flatMap((s) => [s.from, s.key])
  )
})

test("suitabilityColorExpression uses the given colours, in step order", () => {
  const scale = getScale("suitability")
  const colors = Object.fromEntries([scale.missing, ...scale.steps].map((e) => [e.key, `color-${e.key}`]))
  const expr = suitabilityColorExpression("p", colors)
  assert.equal(expr[2], `color-${scale.missing.key}`)
  assert.deepEqual(
    expr.slice(3),
    scale.steps.flatMap((s) => [s.from, `color-${s.key}`])
  )
})

test("trafficWidthExpression starts at the first width and steps up", () => {
  const scale = getScale("traffic")
  const [first, ...rest] = scale.steps
  const expr = trafficWidthExpression()
  assert.deepEqual(expr.slice(0, 3), ["step", ["coalesce", ["get", scale.property], 0], first.width])
  assert.deepEqual(
    expr.slice(3),
    rest.flatMap((s) => [s.from, s.width])
  )
  // MapLibre's step needs ascending stops
  const stops = rest.map((s) => s.from)
  assert.deepEqual(stops, [...stops].sort((a, b) => a - b))
})
