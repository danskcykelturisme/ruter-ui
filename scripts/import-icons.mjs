// Copies the UI icons listed in icons/lucide.json out of Lucide into icons/,
// with Lucide's licence. ruter-ui owns the copies: nothing loads Lucide at
// build or run time, and this script only runs when the list changes.
//
//   npm run import:icons
//
// To add an icon, find its name on https://lucide.dev/icons, add it to the
// list and re-run. Bumping "version" re-imports every listed icon from that
// release; review the diff, since Lucide redraws icons now and then.
//
// Lucide is ISC licensed (icons that came from Feather, MIT). Both licences
// only ask that the notice travels with the copies: icons/LICENSE, and the
// licence comment Lucide puts at the top of each file.

import { execFileSync } from "node:child_process"
import { mkdtemp, readFile, rm, writeFile, copyFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

const { version, icons } = JSON.parse(await readFile("icons/lucide.json", "utf8"))
const tmp = await mkdtemp(join(tmpdir(), "ruter-ui-lucide-"))

try {
  execFileSync("npm", ["pack", `lucide-static@${version}`, "--pack-destination", tmp, "--silent"], {
    stdio: ["ignore", "ignore", "inherit"]
  })
  execFileSync("tar", ["-xzf", join(tmp, `lucide-static-${version}.tgz`), "-C", tmp])
  const pkg = join(tmp, "package")

  const missing = []
  for (const name of icons) {
    let svg
    try {
      svg = await readFile(join(pkg, "icons", `${name}.svg`), "utf8")
    } catch {
      missing.push(name)
      continue
    }
    // Sized by CSS, not by the file; Lucide's class names aren't ours
    svg = svg
      .replace(/\s+width="24"/, "")
      .replace(/\s+height="24"/, "")
      .replace(/\s+class="[^"]*"/, "")
    await writeFile(join("icons", `${name}.svg`), svg.trim() + "\n")
  }
  await copyFile(join(pkg, "LICENSE"), join("icons", "LICENSE"))

  if (missing.length) {
    console.error(`not in lucide-static ${version}: ${missing.join(", ")}`)
    process.exitCode = 1
  }
  console.log(`icons: ${icons.length - missing.length} from lucide-static ${version}`)
} finally {
  await rm(tmp, { recursive: true, force: true })
}
