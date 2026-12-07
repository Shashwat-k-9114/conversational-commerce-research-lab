import { defineConfig, devices } from "@playwright/test";

const PORT = 3200;
export const E2E_ENV = {
  DATABASE_URL: "postgres://cclab:cclab_local@localhost/cclab_e2e",
  ALLOCATION_SEED: "e2e-allocation-seed-0123456789abcdef0123",
  SESSION_PEPPER: "e2e-session-pepper-0123456789abcdef01234",
  LLM_MODE: "FIXTURE",
  TRADITIONAL_DELAY_MS: "0",
};

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: [["list"], ["json", { outputFile: "test-results/e2e.json" }]],
  globalSetup: "./tests/e2e/global-setup.ts",
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure", screenshot: "only-on-failure" },
  projects: [
    { name: "mobile", use: { ...devices["Pixel 7"], browserName: "chromium" } },
    { name: "desktop", use: { viewport: { width: 1440, height: 900 }, browserName: "chromium" } },
  ],
  webServer: { command: `npx next start -p ${PORT}`, port: PORT, reuseExistingServer: false, env: E2E_ENV, timeout: 60_000 },
});
