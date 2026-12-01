import { test } from "node:test"
import assert from "node:assert/strict"
import { readFile, readdir } from "node:fs/promises"

// ruter.css draws some icons as CSS masks (the accordion marker, the select and
// dropdown-menu chevrons) so they show without JavaScript. Their path data is copied from
// icons/; this keeps the copies in step when the icons are re-imported.
test("every icon path masked in ruter.css is a path in icons/", async () => {
  const css = await readFile("theme/ruter.css", "utf8")
  const masked = [...css.matchAll(/url\("data:image\/svg\+xml,[^"]*"\)/g)].flatMap(([url]) =>
    [...url.matchAll(/ d='([^']+)'/g)].map(([, d]) => d)
  )
  assert.ok(masked.length > 0, "no masked icon paths found in ruter.css")

  const paths = new Set()
  for (const file of (await readdir("icons")).filter((f) => f.endsWith(".svg"))) {
    const svg = await readFile(`icons/${file}`, "utf8")
    for (const [, d] of svg.matchAll(/ d="([^"]+)"/g)) paths.add(d)
  }
  for (const d of masked) assert.ok(paths.has(d), `ruter.css masks a path that isn't in icons/: ${d}`)
})
