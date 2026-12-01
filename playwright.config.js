import { defineConfig, devices } from "@playwright/test"

const port = 5199

// Browser tests: a smoke test over the docs site and behaviour tests for the
// page components. The dev server builds dist/ and serves the repo root.
export default defineConfig({
  testDir: "tests/e2e",
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "retain-on-failure"
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "node scripts/build.mjs --serve",
    env: { PORT: String(port) },
    url: `http://localhost:${port}/demo/`,
    reuseExistingServer: !process.env.CI
  }
})
