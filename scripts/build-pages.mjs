// Assembles the docs site for GitHub Pages in _site/, keeping the repo's
// layout (demo/, dist/, node_modules/maplibre-gl/dist/) so the pages' relative
// links work unchanged. Run after `npm run build`.
//
// Kontrapunkt Miki is a licensed typeface, so the published site leaves out
// its font files and the map's Miki glyphs: text falls back to the system
// sans-serif and map labels to the basemap's own font.
//
//   node scripts/build-pages.mjs

import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"

const out = "_site"

await rm(out, { recursive: true, force: true })
await mkdir(out)

// The library, without Miki
await cp("dist", join(out, "dist"), {
  recursive: true,
  filter: (src) => !src.startsWith(join("dist", "fonts"))
})
await writeFile(
  join(out, "dist/ruter-fonts.css"),
  "/* Kontrapunkt Miki is licensed and not published here: text uses the system font. */\n"
)

// MapLibre: the ESM build and its chunks
const maplibre = "node_modules/maplibre-gl/dist"
await mkdir(join(out, maplibre), { recursive: true })
for (const file of ["maplibre-gl.mjs", "maplibre-gl-shared.mjs", "maplibre-gl-worker.mjs", "maplibre-gl.css"]) {
  await cp(join(maplibre, file), join(out, maplibre, file))
}

// The docs, without the Miki glyphs; maps then keep the basemap's fonts
await cp("demo", join(out, "demo"), {
  recursive: true,
  filter: (src) => !src.startsWith(join("demo", "glyphs"))
})
for (const dir of [join(out, "demo"), join(out, "demo/components")]) {
  for (const file of await readdir(dir)) {
    if (!file.endsWith(".html")) continue
    const path = join(dir, file)
    const html = await readFile(path, "utf8")
    await writeFile(path, html.replace(/\s+glyphs="[^"]*"/g, ""))
  }
}

// The site root opens the docs
await writeFile(
  join(out, "index.html"),
  `<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0; url=demo/"><title>ruter-ui</title><a href="demo/">ruter-ui docs</a>\n`
)

console.log(`pages: ${out}/`)
