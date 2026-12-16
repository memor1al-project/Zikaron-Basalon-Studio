import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end specs. Public routes need nothing but the dev server; the collection wizard sits
 * behind Firebase Auth, so its specs are tagged @emulator and skipped unless E2E_EMULATORS=1
 * (they then expect the Auth + Firestore emulators — see "Testing" in README.md).
 */
const PORT = 5199;
const useEmulators = process.env.E2E_EMULATORS === "1";

export default defineConfig({
  testDir: "./e2e",
  // macOS leaves "._name" AppleDouble stubs beside files on some volumes; they are not specs.
  testIgnore: "**/._*",
  // The emulator specs share one emulator, and each test wipes it first; run in parallel,
  // one file's reset deletes another file's signed-in user mid-test. One worker then.
  fullyParallel: false,
  workers: process.env.CI || useEmulators ? 1 : undefined,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : [["list"]],
  timeout: 45_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "on-first-retry",
    acceptDownloads: true,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npx vite --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}/sign-in`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      // Made-up values: the app only needs them to be present. Process env wins over
      // app/.env.local, so a developer's real project is never touched by a test run.
      VITE_FIREBASE_API_KEY: "e2e-fake-api-key",
      VITE_FIREBASE_AUTH_DOMAIN: "demo-zikaron.firebaseapp.com",
      VITE_FIREBASE_PROJECT_ID: "demo-zikaron",
      VITE_FIREBASE_STORAGE_BUCKET: "demo-zikaron.appspot.com",
      VITE_FIREBASE_MESSAGING_SENDER_ID: "0",
      VITE_FIREBASE_APP_ID: "1:0:web:e2e",
      VITE_API_BASE_URL: "http://127.0.0.1:1/unreachable",
      VITE_USE_EMULATORS: useEmulators ? "1" : "",
    },
  },
});
