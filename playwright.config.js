import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  workers: 1,
  retries: 0,
  timeout: 75000,
  forbidOnly: true,
  outputDir: "qa-artifacts/access/run",
  reporter: [
    ["list"],
    ["json", { outputFile: "qa-artifacts/access/results.json" }],
    ["html", { outputFolder: "qa-artifacts/access/report", open: "never" }],
  ],
  use: {
    baseURL: "http://127.0.0.1:3001",
    viewport: { width: 1440, height: 920 },
    video: "on",
    screenshot: "only-on-failure",
    actionTimeout: 8000,
    timezoneId: "Asia/Kolkata",
  },
  webServer: {
    command: "node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3001",
    env: { DATABASE_URL:"", DB_NAME: "ok_credit_access_qa", DB_HOST: "127.0.0.1" },
    port: 3001,
    reuseExistingServer: false,
    timeout: 60000,
  },
});
