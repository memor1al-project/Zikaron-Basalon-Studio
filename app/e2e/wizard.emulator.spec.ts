import { ENGLISH_SECTION_TITLES, downloadBytes, htmlOf, pptxSlideTexts } from "./helpers";
import { EMULATORS_ENABLED, assertEmulatorsRunning, resetEmulators, signInAs } from "./emulator";
import { expect, test } from "./fixtures";
import type { Page } from "@playwright/test";

/**
 * The collection wizard behind sign-in: profile -> connect -> materials -> family tree -> story
 * -> summary. Needs the Firebase emulators; see "Testing" in app/README.md.
 *
 *   cd app && npm run emulators          # terminal 1 (needs Java 21+)
 *   cd app && npm run test:e2e:emulators # terminal 2
 *
 * Skipped without E2E_EMULATORS=1, so a plain `npm run test:e2e` stays hermetic.
 */
test.describe("collection wizard @emulator", () => {
  test.skip(!EMULATORS_ENABLED, "needs the Firebase emulators: run with E2E_EMULATORS=1 (see app/README.md)");

  test.beforeAll(async () => {
    await assertEmulatorsRunning();
  });
  test.beforeEach(async () => {
    await resetEmulators();
  });

  /** Signs in, saves a profile in the page's current language, and lands on the connect step. */
  async function startStory(page: Page, home = "/sign-in") {
    await signInAs(page, "family@example.com", home);
    await page.getByRole("button", { name: /Family member|בן או בת משפחה/ }).click();
    await page.getByRole("button", { name: /^(Continue|Save|Next|המשך|שמירה|שמור)/ }).last().click();
    await page.waitForURL("**/collection/connect");
  }

  async function connectTwoFiles(page: Page) {
    // The hidden input behind the "Choose files directly" card.
    const input = page.locator("label", { hasText: /Choose files directly|בחירת קבצים ישירות/ }).locator("input[type=file]");
    await input.setInputFiles([
      { name: "wedding-1948.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not-really-a-jpeg") },
      { name: "letter.txt", mimeType: "text/plain", buffer: Buffer.from("Dear Rivka, we lived in Stryj before the war.") },
    ]);
    await page.waitForURL("**/collection/materials");
  }

  test("a signed-out visitor is sent to sign-in, a signed-in one without a profile to the profile", async ({ page }) => {
    await page.goto("/collection/materials");
    await expect(page).toHaveURL(/\/sign-in$/);
    await signInAs(page);
    await page.goto("/collection/materials");
    await expect(page).toHaveURL(/\/profile$/);
  });

  test("profile, then connect files: the materials grid shows them", async ({ page }) => {
    await startStory(page);
    await expect(page.getByText("Where do this story's materials live?")).toBeVisible();
    await connectTwoFiles(page);

    await expect(page.getByText("2 files found")).toBeVisible();
    await expect(page.getByRole("button", { name: /wedding-1948\.jpg/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /letter\.txt/ })).toBeVisible();
    await expect(page.getByText("Photo", { exact: true })).toBeVisible();
    await expect(page.getByText("Text", { exact: true })).toBeVisible();
  });

  test("the family tree page opens from the materials step", async ({ page }) => {
    await startStory(page);
    await connectTwoFiles(page);
    await page.getByText("Continue to the family tree →").click();
    await expect(page).toHaveURL(/\/collection\/familytree$/);
    await expect(page.getByRole("heading", { name: "Family tree" })).toBeVisible();
    await expect(page.getByText("Start from scratch")).toBeVisible();
    await expect(page.getByRole("button", { name: "Add the first person" })).toBeVisible();
    await expect(page.getByText("What's a GEDCOM file?")).toBeVisible();
  });

  test("an imported GEDCOM file appears as a tree", async ({ page }) => {
    await startStory(page);
    await connectTwoFiles(page);
    await page.goto("/collection/familytree");
    const gedcom = [
      "0 HEAD",
      "0 @I1@ INDI",
      "1 NAME Miriam /Helfgott/",
      "1 SEX F",
      "1 BIRT",
      "2 DATE 1902",
      "0 @I2@ INDI",
      "1 NAME Yosef /Helfgott/",
      "1 SEX M",
      "0 @F1@ FAM",
      "1 HUSB @I2@",
      "1 WIFE @I1@",
      "0 TRLR",
    ].join("\n");
    await page.locator("input[type=file]").setInputFiles({
      name: "family.ged",
      mimeType: "text/plain",
      buffer: Buffer.from(gedcom),
    });
    await expect(page.getByRole("img", { name: "Family tree with 2 people" })).toBeVisible();
    await expect(page.locator("svg text", { hasText: "Miriam" }).first()).toBeVisible();
    await expect(page.locator("svg text", { hasText: "Yosef" }).first()).toBeVisible();
  });

  test("a typed story answer is saved and shows up on the summary", async ({ page }) => {
    await startStory(page);
    await connectTwoFiles(page);

    await page.goto("/collection/story/scene");
    await expect(page.getByRole("heading", { name: "Setting the scene" })).toBeVisible();
    await page.getByRole("textbox").first().fill("Winter 1938 to spring 1949");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText(/saved/i).first()).toBeVisible();

    // Survives a reload: it came back from Firestore, not from the page.
    await page.reload();
    await expect(page.getByRole("textbox").first()).toHaveValue("Winter 1938 to spring 1949");

    await page.goto("/collection/summary");
    await expect(page.getByText("Make something from this story")).toBeVisible();
    await expect(page.getByText("Winter 1938 to spring 1949")).toBeVisible();
    await expect(page.getByRole("button", { name: /Keepsake booklet/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Presentation/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Article/ })).toBeVisible();
  });

  test("the summary's article and presentation download as .html and .pptx", async ({ page }) => {
    await startStory(page);
    await connectTwoFiles(page);
    await page.goto("/collection/story/scene");
    await page.getByRole("textbox").first().fill("Winter 1938 to spring 1949");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText(/saved/i).first()).toBeVisible();
    await page.goto("/collection/summary");

    const articleDownload = page.waitForEvent("download");
    await page.getByRole("button", { name: /^Article/ }).click();
    const article = await articleDownload;
    expect(article.suggestedFilename()).toMatch(/\.html$/);
    const html = htmlOf(await downloadBytes(article));
    expect(html).toContain("Setting the scene");
    expect(html).toContain("Winter 1938 to spring 1949");

    const deckDownload = page.waitForEvent("download");
    await page.getByRole("button", { name: /^Presentation/ }).click();
    const deck = await deckDownload;
    expect(deck.suggestedFilename()).toMatch(/\.pptx$/);
    expect((await pptxSlideTexts(deck)).join("\n")).toContain("Winter 1938 to spring 1949");
  });

  test("in Hebrew the downloaded deck and article carry no English section titles", async ({ page }) => {
    await startStory(page, "/he/sign-in");
    await connectTwoFiles(page);
    await page.goto("/he/collection/story/scene");
    await page.getByRole("textbox").first().fill("חורף 1938 עד אביב 1949");
    await page.getByRole("button", { name: "שמירה", exact: true }).click();
    // The "Saved." note is not translated yet; either language means the write finished.
    await expect(page.getByText(/^(נשמר|Saved)\.?$/).first()).toBeVisible();
    await page.goto("/he/collection/summary");

    const articleDownload = page.waitForEvent("download");
    await page.getByRole("button", { name: /כתבה/ }).click();
    const article = await articleDownload;
    expect(article.suggestedFilename()).toMatch(/\.html$/);
    const html = htmlOf(await downloadBytes(article));
    expect(html).toContain('dir="rtl"');
    expect(html).toContain("חורף 1938 עד אביב 1949");
    for (const title of ENGLISH_SECTION_TITLES) expect(html, `article: ${title}`).not.toContain(title);

    const deckDownload = page.waitForEvent("download");
    await page.getByRole("button", { name: /מצגת/ }).click();
    const slides = (await pptxSlideTexts(await deckDownload)).join("\n");
    expect(slides).toMatch(/[֐-׿]/);
    for (const title of ENGLISH_SECTION_TITLES) expect(slides, `deck: ${title}`).not.toContain(title);
  });

  test("adding a YouTube link makes a card whose detail embeds the privacy-friendly player", async ({ page }) => {
    await startStory(page);
    await connectTwoFiles(page);

    await page.getByRole("button", { name: /Add a link/ }).click();
    await page.getByRole("textbox").last().fill("https://youtu.be/dQw4w9WgXcQ");
    await page.keyboard.press("Enter");

    const card = page.getByRole("button", { name: /dQw4w9WgXcQ|YouTube/i }).first();
    await expect(card).toBeVisible();
    await card.click();

    const frame = page.locator("iframe[src*='youtube-nocookie.com/embed/dQw4w9WgXcQ']");
    await expect(frame).toHaveCount(1);
    // Never the cookie-setting host.
    await expect(page.locator("iframe[src*='www.youtube.com/embed']")).toHaveCount(0);
  });
});
