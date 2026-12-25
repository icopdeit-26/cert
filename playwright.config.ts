import { defineConfig } from "@playwright/test";

/** Server uji memakai database lokal yang diisi `npm run db:seed:synthetic` pada database kosong. */
export default defineConfig({
  testDir: "tests/e2e", workers: 1, fullyParallel: false, timeout: 120_000, expect: { timeout: 15_000 }, reporter: [["list"]], outputDir: "test-results",
  use: { baseURL: "http://localhost:3000", locale: "id-ID", timezoneId: "Asia/Jakarta", launchOptions: process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}, screenshot: "only-on-failure" },
  webServer: { command: "npm start", url: "http://localhost:3000/api/ready", reuseExistingServer: !process.env.CI, timeout: 60_000 },
});
