import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  use: {
    channel: "chrome",
    baseURL: process.env.BASE_URL || "http://localhost:3000",
  },
  projects: [
    { name: "mobile", use: { viewport: { width: 390, height: 844 } } },
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
  ],
  expect: { timeout: 18000 },
  timeout: 90000,
});
