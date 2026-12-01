// Copies the content symbols out of the ruter.dk repo into symbols/ and runs
// them through SVGO. Re-run it when the designer exports new or changed
// symbols there; the widget keeps its own copies.
//
//   node scripts/import-symbols.mjs ../ruter2.0_widget/static/widget_app/images
//
// SVGO strips Illustrator's metadata and moves its <style> classes (.cls-1,
// .st0, the same names in every file) onto the shapes as attributes, so two
// symbols inlined on one page can't restyle each other. Any id still needed
// (gradients, clip paths) is prefixed with the file name for the same reason.

import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises"
import { basename, dirname, join } from "node:path"
import { optimize } from "svgo"
import { SYMBOLS_DIR } from "./symbols.mjs"

const source = process.argv[2]
if (!source) {
  console.error("usage: node scripts/import-symbols.mjs <ruter.dk static/widget_app/images>")
  process.exit(1)
}

// The content symbols. The rest of that folder is the widget's UI (zoom,
// fullscreen, map lock, info) and belongs in a UI icon set instead.
const INCLUDE = [/^NRUT-/, /^RDK-/, /^pill_/, /^bubble_/, /^cykelvaert/, /^icons\//]
const EXCLUDE = [/^icons\/test-/]

const config = (path) => ({
  path,
  multipass: true,
  floatPrecision: 4,
  plugins: [
    {
      name: "preset-default",
      params: {
        overrides: {
          inlineStyles: { onlyMatchedOnce: false },
          // Both visibly move edges on some symbols (checked by rendering each
          // before and after): curve rewriting, and merging overlapping shapes
          convertPathData: false,
          mergePaths: false
        }
      }
    },
    "convertStyleToAttrs",
    {
      name: "prefixIds",
      params: { prefix: basename(path, ".svg").replace(/[^a-zA-Z0-9]+/g, "-") }
    }
  ]
})

async function list(dir, prefix = "") {
  const files = []
  for (const entry of await readdir(join(dir, prefix), { withFileTypes: true })) {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name
    if (entry.isDirectory()) files.push(...(await list(dir, path)))
    else if (entry.name.endsWith(".svg")) files.push(path)
  }
  return files
}

const paths = (await list(source))
  .filter((p) => INCLUDE.some((re) => re.test(p)) && !EXCLUDE.some((re) => re.test(p)))
  .sort()

await rm(SYMBOLS_DIR, { recursive: true, force: true })

let before = 0
let after = 0
const leftovers = []
for (const path of paths) {
  const input = await readFile(join(source, path), "utf8")
  const { data } = optimize(input, config(path))
  if (/<style|class="/.test(data)) leftovers.push(path)
  const out = join(SYMBOLS_DIR, path)
  await mkdir(dirname(out), { recursive: true })
  await writeFile(out, data + "\n")
  before += Buffer.byteLength(input)
  after += Buffer.byteLength(data) + 1
}

const kb = (n) => `${(n / 1024).toFixed(0)} KB`
console.log(`symbols: ${paths.length} files, ${kb(before)} → ${kb(after)}`)
if (leftovers.length) console.warn(`still styled with classes: ${leftovers.join(", ")}`)
