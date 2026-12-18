import { defineConfig, devices } from "@playwright/test";

/**
 * E2E contra uma instância já em execução (E2E_BASE_URL) com malha SIMULADA
 * (OSM_GRAPH_KIND=simulated) e o seed de e2e/seed-e2e.ts aplicado.
 * Com E2E_START_SERVER=1 o Playwright sobe `next start` sozinho (requer build prévio).
 */
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";

export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.spec.ts",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    locale: "pt-BR",
    timezoneId: "America/Asuncion",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer:
    process.env.E2E_START_SERVER === "1"
      ? {
          command: "pnpm start",
          url: `${baseURL}/api/health`,
          reuseExistingServer: true,
          timeout: 120_000,
        }
      : undefined,
});
