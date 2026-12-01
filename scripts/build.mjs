// Builds dist/: one ESM bundle (Lit included, MapLibre not), the theme CSS,
// MapLibre's stylesheet (imported by ruter.css into a cascade layer), fonts,
// taxonomy.json for server-side use, and the content symbols with their
// manifest, symbols.json.
//
//   node scripts/build.mjs          build once
//   node scripts/build.mjs --serve  rebuild on change and serve the repo root

import * as esbuild from "esbuild"
import { cp, mkdir, rm, writeFile } from "node:fs/promises"
import { watch } from "node:fs"
import { SYMBOLS_DIR, buildManifest } from "./symbols.mjs"

const serve = process.argv.includes("--serve")
const port = Number(process.env.PORT || 5180)

async function copyAssets() {
  await mkdir("dist/fonts", { recursive: true })
  await cp("theme/ruter.css", "dist/ruter.css")
  await cp("theme/ruter-fonts.css", "dist/ruter-fonts.css")
  await cp("theme/fonts", "dist/fonts", { recursive: true })
  await cp("node_modules/maplibre-gl/dist/maplibre-gl.css", "dist/maplibre-gl.css")
  await cp("src/data/taxonomy.json", "dist/taxonomy.json")
  await cp(SYMBOLS_DIR, "dist/symbols", { recursive: true })
  await writeFile("dist/symbols.json", JSON.stringify(await buildManifest(), null, 2) + "\n")
}

const options = {
  entryPoints: ["src/index.js"],
  outfile: "dist/ruter-ui.js",
  bundle: true,
  format: "esm",
  target: "es2022",
  sourcemap: true,
  minify: !serve,
  logLevel: "info"
}

await rm("dist", { recursive: true, force: true })
await copyAssets()

if (serve) {
  const ctx = await esbuild.context(options)
  await ctx.watch()
  for (const dir of ["theme", "src/data", SYMBOLS_DIR]) {
    watch(dir, { recursive: true }, () => copyAssets().catch(console.error))
  }
  const { port: actual } = await ctx.serve({ servedir: ".", port })
  console.log(`demo: http://localhost:${actual}/demo/`)
} else {
  await esbuild.build(options)
}
