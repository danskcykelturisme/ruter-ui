#!/usr/bin/env node
// Cut a release in two steps, each one command:
//
//   npm run release -- <patch|minor|major|X.Y.Z> [--dry-run]
//     From origin/main: bumps package.json and the lockfile, renames CHANGELOG's
//     "## Unreleased" heading to the version, updates the README's example tag,
//     builds, runs the unit tests and opens a "Release X.Y.Z" PR from release/X.Y.Z.
//     When run in a terminal it then offers to finish straight away.
//
//   npm run release -- finish [--dry-run]
//     Waits for the open release PR's checks, squash-merges it, tags the merge
//     commit vX.Y.Z and pushes the tag, which runs .github/workflows/release.yml,
//     then waits for that workflow and prints the release URL.
//
// Every check runs before anything changes, so a refused release leaves the repo as it was.

import { execFileSync, spawnSync } from "node:child_process"
import { readFileSync, writeFileSync } from "node:fs"
import { createInterface } from "node:readline/promises"

const BUMPS = ["patch", "minor", "major"]
const args = process.argv.slice(2)
const dryRun = args.includes("--dry-run")
const command = args.find((a) => !a.startsWith("--"))

const USAGE = `Usage:
  npm run release -- <patch|minor|major|X.Y.Z> [--dry-run]   open the release PR
  npm run release -- finish [--dry-run]                       merge it and push the tag`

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
  if (out("git", ["branch", "--list", branch])) fail(`A local ${branch} branch already exists; delete it or finish that release.`)
  const openReleases = openReleasePRs()
  if (openReleases.length) fail(`A release PR is already open: #${openReleases[0].number} (${openReleases[0].title}). Finish or close it first.`)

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
    `Bumps \`package.json\` (and the lockfile) to ${version}, renames the CHANGELOG's "Unreleased" heading to "${version}" and updates the README's example tag. Once merged, \`npm run release -- finish\` tags \`${tag}\`, which runs \`release.yml\`.`,
    `## Changes\n\n${notes}`,
    "Opened by `npm run release`; the build is clean and `npm run test:unit` passes.",
  ].join("\n\n")
  run("gh", ["pr", "create", "--base", "main", "--head", branch, "--title", title, "--body", body])

  if (dryRun) return console.log("\nDry run done; then `npm run release -- finish`.")
  if (!process.stdin.isTTY) return console.log("\nNext, once it's reviewed: npm run release -- finish")
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  const answer = await rl.question("\nWait for checks, squash-merge it and push the tag now? [y/N] ")
  rl.close()
  if (/^y(es)?$/i.test(answer.trim())) return finish()
  console.log("Left open. When it's ready: npm run release -- finish")
}

function openReleasePRs() {
  const prs = JSON.parse(out("gh", ["pr", "list", "--base", "main", "--state", "open", "--json", "number,title,headRefName,url"]))
  return prs.filter((pr) => pr.headRefName.startsWith("release/"))
}

async function finish() {
  preflight()

  const prs = openReleasePRs()
  if (prs.length === 0) fail("There's no open release PR (a release/* branch into main). Open one with `npm run release -- <patch|minor|major>`.")
  if (prs.length > 1) fail(`More than one release PR is open: ${prs.map((p) => `#${p.number}`).join(", ")}. Close all but one.`)
  const pr = prs[0]
  const version = pr.headRefName.slice("release/".length)
  const tag = `v${version}`
  if (!parseVersion(version)) fail(`${pr.headRefName} doesn't name an X.Y.Z version.`)
  if (out("git", ["tag", "--list", tag])) fail(`Tag ${tag} already exists.`)
  const headPkg = JSON.parse(out("gh", ["api", `repos/{owner}/{repo}/contents/package.json?ref=${pr.headRefName}`, "-H", "Accept: application/vnd.github.raw"]))
  if (headPkg.version !== version) fail(`#${pr.number}'s package.json says ${headPkg.version}, not ${version}.`)

  console.log(`\nFinishing ${tag}: ${pr.url}${dryRun ? " (dry run: nothing is changed)" : ""}`)

  step("Waiting for the PR's checks")
  if (!dryRun) await waitForChecksToRegister(pr.number)
  run("gh", ["pr", "checks", String(pr.number), "--watch", "--fail-fast", "--interval", "10"])

  step("Squash-merging")
  run("gh", ["pr", "merge", String(pr.number), "--squash", "--subject", `Release ${version} (#${pr.number})`])
  console.log(`$ git push origin --delete ${pr.headRefName}`)
  if (!dryRun && !succeeds("git", ["push", "--quiet", "origin", "--delete", pr.headRefName])) console.log("  (couldn't delete it; delete it on GitHub)")

  step(`Tagging ${tag}`)
  if (dryRun) {
    console.log(`$ git tag ${tag} <merge commit> && git push origin ${tag}`)
    return console.log("\nDry run done.")
  }
  const mergeCommit = JSON.parse(out("gh", ["pr", "view", String(pr.number), "--json", "mergeCommit"])).mergeCommit?.oid
  if (!mergeCommit) fail(`#${pr.number} reports no merge commit; tag it by hand once it's merged.`)
  run("git", ["fetch", "--quiet", "origin", "main"])
  const merged = JSON.parse(out("git", ["show", `${mergeCommit}:package.json`]))
  if (merged.version !== version) fail(`The merge commit's package.json says ${merged.version}, not ${version}; not tagging.`)
  run("git", ["tag", tag, mergeCommit])
  run("git", ["push", "--quiet", "origin", tag])

  step("Waiting for the release workflow")
  const runId = await findReleaseRun(tag)
  if (runId) run("gh", ["run", "watch", runId, "--exit-status", "--interval", "10"])
  else console.log("  The release workflow hasn't started yet; check the Actions tab.")

  const url = out("gh", ["release", "view", tag, "--json", "url", "--jq", ".url"])
  console.log(`\n✓ ruter-ui ${version} is released: ${url}`)
}

// Right after a push, `gh pr checks` reports "no checks" until CI has registered its runs.
async function waitForChecksToRegister(number) {
  for (let attempt = 0; attempt < 12; attempt++) {
    const { statusCheckRollup } = JSON.parse(out("gh", ["pr", "view", String(number), "--json", "statusCheckRollup"]))
    if (statusCheckRollup.length) return
    await new Promise((resolve) => setTimeout(resolve, 5000))
  }
  fail(`No checks have started on #${number} after a minute; look at the PR.`)
}

async function findReleaseRun(tag) {
  for (let attempt = 0; attempt < 12; attempt++) {
    const id = out("gh", ["run", "list", "--workflow", "release.yml", "--branch", tag, "--limit", "1", "--json", "databaseId", "--jq", ".[0].databaseId"])
    if (id) return id
    await new Promise((resolve) => setTimeout(resolve, 5000))
  }
  return null
}

try {
  if (!command || command === "help" || args.includes("--help")) console.log(USAGE)
  else if (command === "finish") await finish()
  else await prepare(command)
} catch (error) {
  if (!(error instanceof Refusal)) throw error
  console.error(`\n✗ ${error.message}`)
  process.exitCode = 1
}
