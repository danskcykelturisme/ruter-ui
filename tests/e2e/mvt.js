// A minimal Mapbox Vector Tile encoder for test fixtures: LineString
// features in lng/lat, projected into whichever tile is asked for, so a
// test can serve "the same roads" at every zoom without a tile server.
// Property values are strings or numbers.

const EXTENT = 4096

function varint(out, n) {
  while (n >= 0x80) {
    out.push((n % 0x80) | 0x80)
    n = Math.floor(n / 0x80)
  }
  out.push(n)
}

const zigzag = (n) => (n < 0 ? -2 * n - 1 : 2 * n)
const tag = (field, wire) => (field << 3) | wire

function lengthDelimited(out, field, bytes) {
  varint(out, tag(field, 2))
  varint(out, bytes.length)
  out.push(...bytes)
}

function packed(out, field, numbers) {
  const bytes = []
  for (const n of numbers) varint(bytes, n)
  lengthDelimited(out, field, bytes)
}

function value(v) {
  const out = []
  if (typeof v === "string") {
    lengthDelimited(out, 1, [...new TextEncoder().encode(v)])
  } else if (Number.isInteger(v) && v >= 0) {
    varint(out, tag(4, 0)) // int_value
    varint(out, v)
  } else {
    varint(out, tag(3, 1)) // double_value
    out.push(...new Uint8Array(new Float64Array([v]).buffer))
  }
  return out
}

function project([lng, lat], z, x, y) {
  const n = 2 ** z
  const rad = (lat * Math.PI) / 180
  const px = (((lng + 180) / 360) * n - x) * EXTENT
  const py = (((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n - y) * EXTENT
  return [Math.round(px), Math.round(py)]
}

// features: [{ id, coordinates: [[lng, lat], …], properties }]
export function encodeTile(layerName, features, z, x, y) {
  const keys = []
  const values = []
  const index = (list, item) => {
    let i = list.indexOf(item)
    if (i < 0) i = list.push(item) - 1
    return i
  }

  const layer = []
  varint(layer, tag(15, 0)) // version
  varint(layer, 2)
  lengthDelimited(layer, 1, [...new TextEncoder().encode(layerName)])

  for (const feature of features) {
    const f = []
    varint(f, tag(1, 0))
    varint(f, feature.id)
    const tags = []
    for (const [k, v] of Object.entries(feature.properties ?? {})) tags.push(index(keys, k), index(values, v))
    packed(f, 2, tags)
    varint(f, tag(3, 0))
    varint(f, 2) // LINESTRING

    const points = feature.coordinates.map((c) => project(c, z, x, y))
    const geometry = [1 | (1 << 3)] // MoveTo × 1
    let [cx, cy] = [0, 0]
    points.forEach(([px, py], i) => {
      if (i === 1) geometry.push(2 | ((points.length - 1) << 3)) // LineTo × n-1
      geometry.push(zigzag(px - cx), zigzag(py - cy))
      ;[cx, cy] = [px, py]
    })
    packed(f, 4, geometry)
    lengthDelimited(layer, 2, f)
  }

  for (const k of keys) lengthDelimited(layer, 3, [...new TextEncoder().encode(k)])
  for (const v of values) lengthDelimited(layer, 4, value(v))
  varint(layer, tag(5, 0))
  varint(layer, EXTENT)

  const tile = []
  lengthDelimited(tile, 3, layer)
  return Buffer.from(tile)
}
