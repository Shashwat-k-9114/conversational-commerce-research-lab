import { defineConfig, devices } from "@playwright/test";
// Smoke test against the deployed site using a researcher preview link (stored as test data, never counted).
export default defineConfig({
  testDir: "tests/prod",
  workers: 1,
  retries: 0,
  timeout: 180_000,
  reporter: [["list"]],
  use: { baseURL: process.env.PROD_URL ?? "https://conversational-commerce-research-la.vercel.app", trace: "retain-on-failure", screenshot: "only-on-failure" },
  projects: [
    { name: "mobile", use: { ...devices["Pixel 7"], browserName: "chromium" } },
    { name: "desktop", use: { viewport: { width: 1440, height: 900 }, browserName: "chromium" } },
  ],
});
