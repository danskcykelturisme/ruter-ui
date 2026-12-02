#!/usr/bin/env node
// Open a release PR:
//
//   npm run release -- <patch|minor|major|X.Y.Z> [--dry-run]
//     From origin/main: bumps package.json and the lockfile, renames CHANGELOG's
//     "## Unreleased" heading to the version, updates the README's example tag,
//     builds, runs the unit tests and opens a "Release X.Y.Z" PR from release/X.Y.Z.
//
// Merging that PR releases it: .github/workflows/release.yml sees a version on
// main with no tag, tags the merge commit vX.Y.Z and publishes the release.
//
// Every check runs before anything changes, so a refused release leaves the repo as it was.

import { execFileSync, spawnSync } from "node:child_process"
import { readFileSync, writeFileSync } from "node:fs"

const BUMPS = ["patch", "minor", "major"]
const args = process.argv.slice(2)
const dryRun = args.includes("--dry-run")
const command = args.find((a) => !a.startsWith("--"))

const USAGE = `Usage:
  npm run release -- <patch|minor|major|X.Y.Z> [--dry-run]   open the release PR; merging it releases it`

class Refusal extends Error {}
const fail = (message) => {
  throw new Refusal(message)
}

// Captured output, for reads.
const out = (cmd, cmdArgs) => execFileSync(cmd, cmdArgs, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim()
const succeeds = (cmd, cmdArgs) => spawnSync(cmd, cmdArgs, { stdio: "ignore" }).status === 0
// Streamed output, for steps the person should watch. A dry run only prints them, unless `always`.
const run = (cmd, cmdArgs, { always = false } = {}) => {
  console.log(`$ ${[cmd, ...cmdArgs].map(quote).join(" ")}`)
  if (dryRun && !always) return
  const { status } = spawnSync(cmd, cmdArgs, { stdio: "inherit" })
  if (status !== 0) fail(`\`${cmd} ${cmdArgs[0]}\` failed (exit ${status})`)
}
const quote = (s) => (/^[\w./:@=-]+$/.test(s) ? s : `'${s.replaceAll("'", "'\\''")}'`)
const step = (title) => console.log(`\n▸ ${title}`)

function parseVersion(v) {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v)
  return m && m.slice(1).map(Number)
}

function nextVersion(current, bump) {
  const [major, minor, patch] = parseVersion(current)
  if (bump === "major") return `${major + 1}.0.0`
  if (bump === "minor") return `${major}.${minor + 1}.0`
  if (bump === "patch") return `${major}.${minor}.${patch + 1}`
  const wanted = parseVersion(bump) ?? fail(`"${bump}" is neither patch, minor, major nor an X.Y.Z version.\n\n${USAGE}`)
  const cur = parseVersion(current)
  const newer = wanted.findIndex((n, i) => n !== cur[i])
  if (newer === -1 || wanted[newer] < cur[newer]) fail(`${bump} isn't newer than the current ${current}.`)
  return bump
}

// The "## Unreleased" section's body, or null when there is none.
function unreleasedNotes(changelog) {
  const m = /^## Unreleased[ \t]*\n([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(changelog)
  return m && m[1].trim()
}

function preflight() {
  if (!succeeds("gh", ["auth", "status"])) fail("gh isn't signed in: run `gh auth login`.")
  const dirty = out("git", ["status", "--porcelain"])
  if (dirty) fail(`The working tree has changes; commit or set them aside first:\n${dirty}`)
  step("Fetching origin")
  run("git", ["fetch", "--quiet", "--tags", "origin", "main"], { always: true })
}

async function prepare(bump) {
  preflight()

  const pkg = JSON.parse(out("git", ["show", "origin/main:package.json"]))
  const changelog = out("git", ["show", "origin/main:CHANGELOG.md"])
  const notes = unreleasedNotes(changelog)
  if (notes === null) fail("CHANGELOG.md on origin/main has no \"## Unreleased\" section, so there's nothing to release.")
  if (!notes) fail("CHANGELOG.md's \"## Unreleased\" section on origin/main is empty, so there's nothing to release.")

  const version = nextVersion(pkg.version, bump)
  const tag = `v${version}`
  const branch = `release/${version}`
  if (out("git", ["tag", "--list", tag])) fail(`Tag ${tag} already exists.`)
  if (out("git", ["ls-remote", "--heads", "origin", branch])) fail(`origin already has a ${branch} branch.`)
  if (out("git", ["branch", "--list", branch])) fail(`A local ${branch} branch already exists; delete it first.`)
  const openReleases = openReleasePRs()
  if (openReleases.length) fail(`A release PR is already open: #${openReleases[0].number} (${openReleases[0].title}). Merge or close it first.`)

  console.log(`\nReleasing ${pkg.version} → ${version}${dryRun ? " (dry run: nothing is changed)" : ""}\n\n${notes}`)

  step(`Branching ${branch} from origin/main`)
  run("git", ["switch", "--quiet", "--no-track", "-c", branch, "origin/main"])

  step("Bumping the version")
  run("npm", ["version", version, "--no-git-tag-version", "--ignore-scripts"])
  if (!dryRun) {
    writeFileSync("CHANGELOG.md", readFileSync("CHANGELOG.md", "utf8").replace(/^## Unreleased[ \t]*$/m, `## ${version}`))
    const readme = readFileSync("README.md", "utf8")
    const bumped = readme.replace(/\(e\.g\. `v\d+\.\d+\.\d+`\)/, `(e.g. \`${tag}\`)`)
    if (bumped === readme) console.warn("  (README.md's example tag wasn't found; leaving README alone)")
    writeFileSync("README.md", bumped)
  }
  console.log(`  package.json, package-lock.json → ${version}; CHANGELOG "## Unreleased" → "## ${version}"; README example tag → ${tag}`)

  step("Building and running the unit tests")
  run("npm", ["run", "--silent", "build"])
  run("npm", ["run", "--silent", "test:unit"])

  step("Committing, pushing and opening the PR")
  const title = `Release ${version}`
  run("git", ["commit", "--quiet", "-am", `${title}\n\n${notes}`])
  run("git", ["push", "--quiet", "-u", "origin", branch])
  const body = [
    `Bumps \`package.json\` (and the lockfile) to ${version}, renames the CHANGELOG's "Unreleased" heading to "${version}" and updates the README's example tag. Squash-merging it releases it: \`release.yml\` tags the merge commit \`${tag}\` and publishes the release.`,
    `## Changes\n\n${notes}`,
    "Opened by `npm run release`; the build is clean and `npm run test:unit` passes.",
  ].join("\n\n")
  run("gh", ["pr", "create", "--base", "main", "--head", branch, "--title", title, "--body", body])

  if (dryRun) return console.log("\nDry run done.")
  console.log(`\nOnce it's reviewed, squash-merge it; release.yml then tags ${tag} and publishes the release.`)
}

function openReleasePRs() {
  const prs = JSON.parse(out("gh", ["pr", "list", "--base", "main", "--state", "open", "--json", "number,title,headRefName,url"]))
  return prs.filter((pr) => pr.headRefName.startsWith("release/"))
}

try {
  if (!command || command === "help" || args.includes("--help")) console.log(USAGE)
  else if (command === "finish") fail("`finish` is gone: squash-merging the release PR releases it (release.yml tags it).")
  else await prepare(command)
} catch (error) {
  if (!(error instanceof Refusal)) throw error
  console.error(`\n✗ ${error.message}`)
  process.exitCode = 1
}
