import { defineConfig } from "@playwright/test";

// Only the synthetic demo tour runs on production. Keep traces and cookies private.
export default defineConfig({
  testDir: "./tests",
  grep: /@public-demo/,
  timeout: 180000,
  expect: { timeout: 30000 },
  workers: 1,
  projects: [{ name: "render" }],
  use: {
    baseURL: "https://resume-intelligence-platform.onrender.com",
    viewport: { width: 1440, height: 960 },
    reducedMotion: "reduce",
    channel: process.env.CI ? undefined : "chrome",
    trace: "off",
  },
});
