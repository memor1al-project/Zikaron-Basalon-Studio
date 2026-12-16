import { expect, test } from "./fixtures";

test.describe("Hebrew (/he)", () => {
  test("the document is right-to-left Hebrew and the interface is translated", async ({ page }) => {
    await page.goto("/he/presentation/examples");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator("html")).toHaveAttribute("lang", "he");
    await expect(page.getByRole("heading", { name: "סיפורים לדוגמה" })).toBeVisible();
    await expect(page.getByText("התחברו כדי לבנות סיפור משלכם.")).toBeVisible();
    await expect(page.getByText("You're browsing the example stories.")).toHaveCount(0);
  });

  test("the English site is left-to-right", async ({ page }) => {
    await page.goto("/presentation/examples");
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });

  test("the language switch keeps the page and query, in both directions", async ({ page }) => {
    await page.goto("/presentation/conversation?x=1");
    await page.getByRole("link", { name: "עברית" }).click();
    await expect(page).toHaveURL(/\/he\/presentation\/conversation\?x=1$/);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { name: "השיחה", exact: true })).toBeVisible();

    await page.getByRole("link", { name: "English" }).click();
    await expect(page).toHaveURL(/\/presentation\/conversation\?x=1$/);
    await expect(page).not.toHaveURL(/\/he\//);
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  });

  test("internal links stay inside /he", async ({ page }) => {
    await page.goto("/he/presentation/examples");
    await page.locator('a[href="/he/presentation/conversation"]').first().click();
    await expect(page).toHaveURL(/\/he\/presentation\/conversation$/);
  });

  test("a guarded Hebrew page sends a visitor to the Hebrew sign-in", async ({ page }) => {
    await page.goto("/he/collection/connect");
    await expect(page).toHaveURL(/\/he\/sign-in$/);
  });

  test("the worked-story page is Hebrew too, including the product cards", async ({ page }) => {
    await page.goto("/he/presentation/examples/qs58RTZfVdY/story");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByText("Make something from this story")).toHaveCount(0);
  });
});
