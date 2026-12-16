import type { Page } from "@playwright/test";

/**
 * Helpers for the @emulator specs, which need the Firebase Auth (9099) and Firestore (8080)
 * emulators running and the app started with VITE_USE_EMULATORS=1 — playwright.config.ts does
 * the latter whenever E2E_EMULATORS=1.
 */

export const EMULATORS_ENABLED = process.env.E2E_EMULATORS === "1";
export const PROJECT_ID = "demo-zikaron";

const AUTH = "http://127.0.0.1:9099";
const FIRESTORE = "http://127.0.0.1:8080";

/** Throws a useful message when the emulators aren't up, instead of a wall of timeouts. */
export async function assertEmulatorsRunning(): Promise<void> {
  for (const [name, url] of [["Auth", AUTH], ["Firestore", FIRESTORE]] as const) {
    const up = await fetch(url).then(() => true, () => false);
    if (!up) {
      throw new Error(
        `The ${name} emulator is not reachable at ${url}. Start them first (see "Testing" in app/README.md): ` +
          `npm run emulators`
      );
    }
  }
}

/** A clean slate: no users, no documents. */
export async function resetEmulators(): Promise<void> {
  await fetch(`${AUTH}/emulator/v1/projects/${PROJECT_ID}/accounts`, { method: "DELETE" });
  await fetch(`${FIRESTORE}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`, { method: "DELETE" });
}

/**
 * Signs a new user in.
 *
 * Not through the "Continue with Google" button: Firebase's popup flow loads Google's gapi
 * script from apis.google.com even against the emulator, and these specs have no internet.
 * Instead this uses the app's own auth instance (same module URL, so same object) to create
 * an email/password user in the Auth emulator; the app's onAuthStateChanged then sees a
 * signed-in user exactly as it would after Google sign-in.
 */
export async function signInAs(page: Page, email = "family@example.com", home = "/sign-in"): Promise<void> {
  await page.goto(home);
  await page.evaluate(async (address) => {
    const { auth } = await import(/* @vite-ignore */ "/src/lib/firebase.ts");
    const firebaseAuth = await import(/* @vite-ignore */ "/node_modules/.vite/deps/firebase_auth.js");
    await firebaseAuth.createUserWithEmailAndPassword(auth, address, "e2e-password-1");
  }, email);
  await page.waitForURL("**/profile");
}
