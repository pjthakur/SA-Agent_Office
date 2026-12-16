import { defineConfig, devices } from "playwright/test";
import path from "node:path";
const data = path.resolve(".test-runtime/data");
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 45000,
  use: {
    baseURL: "http://127.0.0.1:3107",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    ...devices["Desktop Chrome"],
    viewport: { width: 1440, height: 900 },
    launchOptions: process.env.SA_CHROMIUM_PATH
      ? { executablePath: process.env.SA_CHROMIUM_PATH }
      : {},
  },
  webServer: {
    command: "node scripts/launch.mjs",
    url: "http://127.0.0.1:3107",
    reuseExistingServer: false,
    // Let the local launcher stop its detached worker and web process.
    gracefulShutdown: { signal: "SIGTERM", timeout: 12000 },
    timeout: 90000,
    env: {
      SA_PORT: "3107",
      SA_DATA_DIR: data,
      SA_WORKSPACE_DIR: path.resolve(".test-runtime/workspaces"),
    },
  },
});
