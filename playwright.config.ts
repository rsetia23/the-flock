import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;

/**
 * End-to-end tests run a production build in demo mode: made-up questions and a
 * fake in-memory crowd. They never touch Supabase. Port 3100 keeps them clear of
 * a dev server on 3000.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: `npx next build && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/api/today`,
    // Always a fresh server: reusing one could mean a server wired to the real database.
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      MEDIAN_STORE: "demo",
      PLAYER_COOKIE_SECRET: "e2e-only-cookie-secret-not-used-anywhere-real",
    },
  },
});
