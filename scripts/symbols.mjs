// The content symbols: map and listing symbols for POIs, facilities, route
// types, certifications and landmarks, drawn in Illustrator for ruter.dk.
//
// Paths under symbols/ match the icon values the ruter.dk database stores
// (e.g. "NRUT-c5.svg", "icons/nyhavn.svg"), so an app resolves a symbol as
// `${base}/${value}` without a lookup table. Keep file names stable: renaming
// one breaks every row that points at it.

import { readdir, readFile } from "node:fs/promises"
import { join, relative, sep } from "node:path"

export const SYMBOLS_DIR = "symbols"

// First match wins
const GROUPS = [
  ["landmark", /^icons\//],
  ["certification", /^(cykelvaert|NRUT-cv\d)/],
  ["facility", /^(pill|bubble)_/],
  ["route-type", /^(RDK-|NRUT-star_|NRUT-vandre)/],
  ["poi", /^NRUT-/]
]

export function groupOf(path) {
  const match = GROUPS.find(([, pattern]) => pattern.test(path))
  return match ? match[0] : "other"
}

async function* walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) yield* walk(path)
    else if (entry.name.endsWith(".svg")) yield path
  }
}

// { "NRUT-c5.svg": { group, viewBox, width, height }, ... } sorted by path
export async function buildManifest(dir = SYMBOLS_DIR) {
  const entries = []
  for await (const file of walk(dir)) {
    const path = relative(dir, file).split(sep).join("/")
    const svg = await readFile(file, "utf8")
    const viewBox = svg.match(/viewBox="([^"]+)"/)?.[1]
    if (!viewBox) throw new Error(`${file}: no viewBox`)
    const [, , width, height] = viewBox.trim().split(/[\s,]+/).map(Number)
    entries.push([path, { group: groupOf(path), viewBox, width, height }])
  }
  entries.sort(([a], [b]) => a.localeCompare(b))
  return Object.fromEntries(entries)
}
