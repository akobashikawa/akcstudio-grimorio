import { defineConfig, devices } from "@playwright/test";

const customBrowser = process.env.PLAYWRIGHT_EXECUTABLE_PATH
  ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH }
  : process.env.PLAYWRIGHT_CHANNEL
    ? { channel: process.env.PLAYWRIGHT_CHANNEL }
    : {};

// Si no estamos abriendo el navegador visible (--headed), limpiamos variables gráficas
// para que Chromium use su reloj interno y no congele requestAnimationFrame
if (!process.argv.includes("--headed")) {
  delete process.env.DISPLAY;
  delete process.env.WAYLAND_DISPLAY;
}

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  workers: 1,
  retries: process.env.CI ? 2 : 0,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: process.env.CI ? "on-first-retry" : "off",
    screenshot: "only-on-failure",
    video: "off",
    launchOptions: {
      ...customBrowser,
      args: [
        "--disable-dev-shm-usage",
        "--disable-gpu",
        "--disable-extensions",
        "--disable-background-networking",
      ],
    },
  },
  projects: [
    {
      name: "desktop",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 1000 },
      },
    },
    ...(process.env.CI || process.env.TEST_MOBILE
      ? [
          {
            name: "mobile",
            use: {
              ...devices["iPhone 13"],
              defaultBrowserType: "chromium" as const,
            },
          },
        ]
      : []),
  ],
  webServer: {
    command: "pnpm exec astro preview --host 127.0.0.1 --port 4173",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: !process.env.CI,
    // Astro auto-backgrounds `preview` when it detects an agent; Playwright
    // expects the process to stay attached to the webServer lifecycle.
    env: { ASTRO_PREVIEW_BACKGROUND: "0" },
    timeout: 30000,
  },
});
