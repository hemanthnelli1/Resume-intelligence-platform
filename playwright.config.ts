import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  timeout: 60000,
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:5076",
    viewport: { width: 1440, height: 960 },
    reducedMotion: "reduce",
    channel: process.env.CI ? undefined : "chrome",
    trace: "retain-on-failure",
  },
  webServer: {
    command:
      process.platform === "win32"
        ? ".venv\\Scripts\\python app.py"
        : "python app.py",
    url: "http://127.0.0.1:5076/ready",
    env: {
      PORT: "5076",
      GEMINI_API_KEY: "",
      GROQ_API_KEY: "",
      DATABASE_URL: "sqlite:///test-browser.db",
      APP_ENV: "test",
      PYTHON_DOTENV_DISABLED: "1",
    },
  },
});
