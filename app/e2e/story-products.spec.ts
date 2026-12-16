import { ENGLISH_SECTION_TITLES, downloadBytes, htmlOf, pptxSlideTexts } from "./helpers";
import { expect, test } from "./fixtures";

// Chapters and a worked story exist for this one, and it is a Hebrew testimony, which is the
// case where "follow the interface language" matters most.
const VIDEO = "qs58RTZfVdY";

test.describe("the example story's products", () => {
  test("offers a booklet, a presentation and an article", async ({ page }) => {
    await page.goto(`/presentation/examples/${VIDEO}/story`);
    await expect(page.getByText("Make something from this story")).toBeVisible();
    await expect(page.getByRole("button", { name: /Keepsake booklet/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Presentation/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Article/ })).toBeVisible();
  });

  test("the presentation downloads as a real .pptx with several slides", async ({ page }) => {
    await page.goto(`/presentation/examples/${VIDEO}/story`);
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: /^Presentation/ }).click();
    const file = await download;

    expect(file.suggestedFilename()).toMatch(/\.pptx$/);
    const bytes = await downloadBytes(file);
    // A .pptx is a zip: "PK" magic bytes.
    expect(Array.from(bytes.slice(0, 2))).toEqual([0x50, 0x4b]);
    const slides = await pptxSlideTexts(file);
    expect(slides.length).toBeGreaterThan(3);
    expect(slides.join("\n").length).toBeGreaterThan(200);
  });

  test("the article downloads as a standalone .html page", async ({ page }) => {
    await page.goto(`/presentation/examples/${VIDEO}/story`);
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: /^Article/ }).click();
    const file = await download;

    expect(file.suggestedFilename()).toMatch(/\.html$/);
    const html = htmlOf(await downloadBytes(file));
    expect(html.toLowerCase()).toContain("<!doctype html>");
    expect(html).toMatch(/<html [^>]*dir="(ltr|rtl)"/);
    expect(html).toContain("<h1>");
    // A link back to the recording the answers came from.
    expect(html).toContain(VIDEO);
  });
});

test.describe("the example story's products, in Hebrew", () => {
  test("the presentation has no English section titles", async ({ page }) => {
    // KNOWN BUG while the products i18n work lands: the Hebrew export still carries the
    // wizard's English section titles. test.fail() keeps the suite green and turns into an
    // "unexpected pass" the moment it is fixed - then delete this line.
    test.fail(true, "Hebrew export still contains English section titles");
    await page.goto(`/he/presentation/examples/${VIDEO}/story`);
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: /מצגת/ }).first().click();
    const file = await download;

    expect(file.suggestedFilename()).toMatch(/\.pptx$/);
    const all = (await pptxSlideTexts(file)).join("\n");
    expect(all).toMatch(/[֐-׿]/);
    for (const title of ENGLISH_SECTION_TITLES) expect(all, title).not.toContain(title);
  });

  test("the article is right-to-left with no English section titles", async ({ page }) => {
    // KNOWN BUG while the products i18n work lands: the Hebrew export still carries the
    // wizard's English section titles. test.fail() keeps the suite green and turns into an
    // "unexpected pass" the moment it is fixed - then delete this line.
    test.fail(true, "Hebrew export still contains English section titles");
    await page.goto(`/he/presentation/examples/${VIDEO}/story`);
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: /כתבה/ }).first().click();
    const file = await download;

    expect(file.suggestedFilename()).toMatch(/\.html$/);
    const html = htmlOf(await downloadBytes(file));
    expect(html).toContain('dir="rtl"');
    expect(html).toMatch(/<html [^>]*lang="(he|Hebrew)"/i);
    for (const title of ENGLISH_SECTION_TITLES) expect(html, title).not.toContain(title);
  });
});
