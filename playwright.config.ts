import { defineConfig, devices } from "@playwright/test";

const launchOptions = process.env["CHROMIUM_PATH"] ? { executablePath: process.env["CHROMIUM_PATH"] } : {};

export default defineConfig({
  testDir: "e2e",
  forbidOnly: true,
  reporter: "list",
  use: { baseURL: "http://127.0.0.1:4173", launchOptions },
  webServer: { command: "tsx scripts/serve.ts", url: "http://127.0.0.1:4173", reuseExistingServer: !process.env["CI"] },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
});
