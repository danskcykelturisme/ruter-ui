// Builds dist/: one ESM bundle (Lit included, MapLibre not), the theme CSS,
// MapLibre's stylesheet (imported by ruter.css into a cascade layer), fonts,
// taxonomy.json for server-side use, the content symbols with their manifest
// symbols.json, and the UI icons (icons/, also bundled for <ruter-icon>) with
// their list, icons.json.
//
//   node scripts/build.mjs          build once
//   node scripts/build.mjs --serve  rebuild on change and serve the repo root

import * as esbuild from "esbuild"
import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises"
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
  await mkdir("dist/icons", { recursive: true })
  const icons = await readIcons()
  for (const name of Object.keys(icons)) await cp(`icons/${name}.svg`, `dist/icons/${name}.svg`)
  await cp("icons/LICENSE", "dist/icons/LICENSE")
  await writeFile("dist/icons.json", JSON.stringify(Object.keys(icons), null, 2) + "\n")
}

// { name: "<path …/>…" }: each icon's shapes, without the <svg> wrapper,
// which <ruter-icon> draws itself
async function readIcons() {
  const names = (await readdir("icons")).filter((f) => f.endsWith(".svg")).map((f) => f.slice(0, -4)).sort()
  const icons = {}
  for (const name of names) {
    const svg = await readFile(`icons/${name}.svg`, "utf8")
    const body = svg.match(/<svg[^>]*>([\s\S]*)<\/svg>/)?.[1]
    if (!body) throw new Error(`icons/${name}.svg: no <svg> element`)
    icons[name] = body.replace(/\s*\n\s*/g, "").replace(/\s+\/>/g, "/>")
  }
  return icons
}

// import icons from "ruter:icons"
const iconsPlugin = {
  name: "ruter-icons",
  setup(build) {
    build.onResolve({ filter: /^ruter:icons$/ }, () => ({ path: "icons", namespace: "ruter-icons" }))
    build.onLoad({ filter: /.*/, namespace: "ruter-icons" }, async () => ({
      contents: `export default ${JSON.stringify(await readIcons())}`,
      loader: "js",
      watchDirs: ["icons"]
    }))
  }
}

const options = {
  entryPoints: ["src/index.js"],
  outfile: "dist/ruter-ui.js",
  bundle: true,
  format: "esm",
  target: "es2022",
  sourcemap: true,
  minify: !serve,
  logLevel: "info",
  plugins: [iconsPlugin]
}

await rm("dist", { recursive: true, force: true })
await copyAssets()

if (serve) {
  const ctx = await esbuild.context(options)
  await ctx.watch()
  for (const dir of ["theme", "src/data", SYMBOLS_DIR, "icons"]) {
    watch(dir, { recursive: true }, () => copyAssets().catch(console.error))
  }
  const { port: actual } = await ctx.serve({ servedir: ".", port })
  console.log(`demo: http://localhost:${actual}/demo/`)
} else {
  await esbuild.build(options)
}
