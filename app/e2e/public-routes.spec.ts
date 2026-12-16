import testimonies from "../src/features/presentation/exampleTestimonies.json" with { type: "json" };
import { expect, test } from "./fixtures";

const first = testimonies[0];
/** A testimony spoken in English: the navigator's own labels follow the recording's language. */
const english = testimonies.find((t) => t.id === "TjzE3eVyvz4")!;

test.describe("public routes (no sign-in)", () => {
  test("the example gallery lists every testimony with its chapter count", async ({ page }) => {
    await page.goto("/presentation/examples");
    await expect(page.getByRole("heading", { name: "Example stories" })).toBeVisible();
    await expect(page.getByText(first.title, { exact: true })).toBeVisible();
    await expect(page.getByText(/☰ \d+ chapters/).first()).toBeVisible();
    // The visitor banner offers sign-in rather than the wizard steps.
    await expect(page.getByText("You're browsing the example stories.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Registration" })).toHaveCount(0);
  });

  test("opening a testimony from the gallery shows the navigator, in the recording's language", async ({ page }) => {
    await page.goto("/presentation/examples");
    await page.getByText(first.title, { exact: true }).first().click();
    await expect(page).toHaveURL(new RegExp(`/presentation/examples/${first.id}$`));
    await expect(page.getByText("← All example stories")).toBeVisible();
    // Hebrew testimony: chapter controls are Hebrew even though the Studio is in English.
    await expect(page.getByRole("button", { name: "נגן" })).toBeVisible();
    await expect(page.getByText(/פרק 1 מתוך \d+/)).toBeVisible();
  });

  test("an English testimony gets English navigator controls and a tab to the worked story", async ({ page }) => {
    await page.goto(`/presentation/examples/${english.id}`);
    await expect(page.getByRole("button", { name: "Play" })).toBeVisible();
    await expect(page.getByText(/Chapter 1 of \d+/)).toBeVisible();
    // YouTube is blocked in these specs, so the player reports it rather than hanging.
    await expect(page.getByText("Could not load the YouTube player")).toBeVisible();
    await page.getByText("How this becomes a story").first().click();
    await expect(page).toHaveURL(new RegExp(`/presentation/examples/${english.id}/story$`));
  });

  test("the worked story answers the wizard's own questions, with sections that expand", async ({ page }) => {
    await page.goto(`/presentation/examples/${first.id}/story`);
    await expect(page.getByText("Make something from this story")).toBeVisible();
    await expect(page.getByText(/\d+ of \d+ questions answered by this recording\./)).toBeVisible();
    await expect(page.getByText("What time period does this story cover?")).toBeVisible();
    const lifeBefore = page.getByRole("button", { name: /Life before the war/ });
    await lifeBefore.click();
    await expect(page.getByText("When and where were they born?")).toBeVisible();
  });

  test("the conversation page remembers the questions a host picks", async ({ page }) => {
    await page.goto("/presentation/conversation");
    await expect(page.getByRole("heading", { name: "The conversation", exact: true })).toBeVisible();
    await expect(page.getByText("Why did you come here tonight?")).toBeVisible();

    await page.getByText("Why did you come here tonight?").click();
    await expect.poll(() => page.evaluate(() => localStorage.getItem("zb.conversation.selected"))).toContain(
      "Why did you come here tonight?"
    );
    await page.reload();
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("zb.conversation.selected") ?? "[]"));
    expect(stored).toEqual(["Why did you come here tonight?"]);
  });

  test("resources lists the organisation's kits with download links", async ({ page }) => {
    await page.goto("/resources");
    await expect(page.getByRole("heading", { name: "Guides and materials" })).toBeVisible();
    await expect(page.getByText("ערכת אירוח").first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Download", exact: true }).first()).toHaveAttribute("href", /\.pdf$|resources\//);
  });

  test("the tutorial is Hebrew and its contents link to real chapters", async ({ page }) => {
    await page.goto("/tutorial");
    await expect(page.getByRole("heading", { level: 1, name: /סטודיו הסיפורים/ })).toBeVisible();
    await page.getByRole("link", { name: "עץ המשפחה" }).first().click();
    await expect(page).toHaveURL(/#ch6$/);
    await expect(page.locator("#ch6")).toBeInViewport();
  });

  test("sign-in offers Google and an email link", async ({ page }) => {
    await page.goto("/sign-in");
    await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
    await expect(page.getByPlaceholder("you@example.com")).toBeVisible();
    await expect(page.getByRole("button", { name: "Email me a sign-in link" })).toBeVisible();
  });

  test("the wizard is guarded: /collection/* bounces a visitor to sign-in", async ({ page }) => {
    for (const path of ["/collection/connect", "/collection/materials", "/profile"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/sign-in$/);
    }
  });
});
