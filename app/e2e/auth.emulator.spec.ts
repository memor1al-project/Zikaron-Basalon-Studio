import { EMULATORS_ENABLED, PROJECT_ID, assertEmulatorsRunning, resetEmulators, signInAs } from "./emulator";
import { expect, test } from "./fixtures";
import type { Page } from "@playwright/test";

/**
 * Email-link sign-in, end to end, against the Auth emulator. The emulator keeps every link
 * it "sends" at /emulator/v1/projects/<id>/oobCodes instead of emailing it, so a spec can
 * open the same link a family would click.
 *
 * Also the Firestore rules a new family meets before their story document exists.
 */
test.describe("email-link sign-in @emulator", () => {
  test.skip(!EMULATORS_ENABLED, "needs the Firebase emulators: run with E2E_EMULATORS=1 (see app/README.md)");
  test.describe.configure({ mode: "serial" });

  test.beforeAll(async () => {
    await assertEmulatorsRunning();
  });
  test.beforeEach(async () => {
    await resetEmulators();
  });

  const EMAIL = "grandchild@example.com";

  async function requestLink(page: Page, path = "/sign-in"): Promise<string> {
    await page.goto(path);
    await page.getByPlaceholder("you@example.com").fill(EMAIL);
    await page.getByRole("button", { name: /Email me a sign-in link|שלחו לי קישור/ }).click();
    await expect(page.getByText(/Check your email|בדקו את תיבת/)).toBeVisible();
    return latestLink();
  }

  /** The link as the family's mail app would open it: the continue URL plus the one-time code. */
  async function latestLink(): Promise<string> {
    const res = await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PROJECT_ID}/oobCodes`);
    const { oobCodes } = (await res.json()) as { oobCodes: { email: string; requestType: string; oobLink: string }[] };
    const code = oobCodes.filter((c) => c.email === EMAIL && c.requestType === "EMAIL_SIGNIN").at(-1);
    if (!code) throw new Error("the Auth emulator recorded no sign-in link");
    const emulatorLink = new URL(code.oobLink);
    const link = new URL(emulatorLink.searchParams.get("continueUrl")!);
    for (const key of ["apiKey", "oobCode", "mode", "lang"]) {
      const value = emulatorLink.searchParams.get(key);
      if (value) link.searchParams.set(key, value);
    }
    return link.href;
  }

  test("the link signs the family in, in the browser that asked for it", async ({ page }) => {
    const link = await requestLink(page);
    await page.goto(link);
    await page.waitForURL("**/profile");
    expect(page.url()).not.toContain("oobCode");
  });

  test("on another device the address is asked for, and a wrong one is refused", async ({ page, browser }) => {
    const link = await requestLink(page);

    const other = await browser.newContext();
    const phone = await other.newPage();
    await phone.goto(link);
    await expect(phone.getByRole("button", { name: "Finish signing in" })).toBeVisible();

    await phone.locator("#confirm-email").fill("someone.else@example.com");
    await phone.getByRole("button", { name: "Finish signing in" }).click();
    await expect(phone.getByRole("alert")).toContainText("isn't the email address");

    await phone.locator("#confirm-email").fill(EMAIL);
    await phone.getByRole("button", { name: "Finish signing in" }).click();
    await phone.waitForURL("**/profile");
    await other.close();
  });

  test("a used link says so and offers a new one", async ({ page, browser }) => {
    const link = await requestLink(page);
    await page.goto(link);
    await page.waitForURL("**/profile");

    const other = await browser.newContext();
    const again = await other.newPage();
    await again.goto(link);
    await again.locator("#confirm-email").fill(EMAIL);
    await again.getByRole("button", { name: "Finish signing in" }).click();
    await expect(again.getByRole("alert")).toContainText("expired or was already used");
    await expect(again.getByRole("button", { name: "Email me a sign-in link" })).toBeVisible();
    await other.close();
  });

  test("the Hebrew sign-in page is in Hebrew and the link brings the family back to it", async ({ page }) => {
    const link = await requestLink(page, "/he/sign-in");
    expect(new URL(link).pathname).toBe("/he/sign-in");
    await expect(page.getByText("בדקו את תיבת הדואר שלכם", { exact: false })).toBeVisible();
    await expect(page.getByText("Check your email")).toHaveCount(0);
    await page.goto(link);
    await page.waitForURL("**/he/profile");
  });
});

test.describe("story rules for a new family @emulator", () => {
  test.skip(!EMULATORS_ENABLED, "needs the Firebase emulators: run with E2E_EMULATORS=1 (see app/README.md)");

  test.beforeAll(async () => {
    await assertEmulatorsRunning();
  });
  test.beforeEach(async () => {
    await resetEmulators();
  });

  /**
   * Reads a document as the signed-in user, through the Firestore emulator's REST API with
   * that user's ID token, so the security rules apply exactly as they do to the app. (The
   * app's own client can't be reached from here without loading a second copy of the SDK.)
   * "ok" covers both found and not-found; a refusal is "permission-denied".
   */
  async function readDoc(page: Page, path: string): Promise<string> {
    const token = await page.evaluate(async () => {
      const { auth } = await import(/* @vite-ignore */ "/src/lib/firebase.ts");
      return (await auth.currentUser.getIdToken()) as string;
    });
    const res = await fetch(
      `http://127.0.0.1:8080/v1/projects/${PROJECT_ID}/databases/(default)/documents/${path}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (res.ok || res.status === 404) return "ok";
    if (res.status === 403) return "permission-denied";
    return `${res.status} ${await res.text()}`;
  }

  function uidOf(page: Page): Promise<string> {
    return page.evaluate(async () => {
      const { auth } = await import(/* @vite-ignore */ "/src/lib/firebase.ts");
      return auth.currentUser.uid as string;
    });
  }

  test("before the story exists, the owner can read its details, and nobody else can", async ({ page, browser }) => {
    await signInAs(page, "first@example.com");
    const uid = await uidOf(page);
    expect(await readDoc(page, `stories/${uid}`)).toBe("ok");
    expect(await readDoc(page, `stories/${uid}/details/familyTree`)).toBe("ok");

    const other = await browser.newContext();
    const stranger = await other.newPage();
    await signInAs(stranger, "stranger@example.com");
    expect(await readDoc(stranger, `stories/${uid}/details/familyTree`)).toBe("permission-denied");
    expect(await readDoc(stranger, `stories/${uid}`)).toBe("permission-denied");
    await other.close();
  });
});
